#!/usr/bin/env python3
"""The system map's gap list (OpenSpec change keep-system-map-current, 16 Dec 2026).

The goal (main session brief, 16 Dec 2026): every connected journey is found before a build, and the map stays
current without anyone remembering to rebuild it. The map in docs/system-map was made by the Nov 2026 audit: people
and helpers named every feature, chose the files it uses (features.json "entry") and wrote its journeys. A script
cannot do that. This script does the part a script can: it lists every app code file that no map row names in its
entry list, and links each one to the features a script can find for it, in this order:
  sources   map rows that name the file only in their "file#" sources (the map's own words);
  uses      the nearest mapped files that use it (imports, page links, register(), router paths, server function
            calls, Worker "main"), at most MAX_HOPS steps up; each user adds 1 / (number of files it uses) to its
            features, so a root layout that imports everything counts little;
  database  the mapped database changes of the same database that define the same function, or touch the same
            table touched by the fewest mapped changes.
Anything else "needs a person", with the reason. Map rows that name a file that is gone are listed too.

  python3 scripts/ci/system_map.py                  write docs/system-map/gaps.json and docs/system-map/GAPS.md
  python3 scripts/ci/system_map.py --check          write nothing; exit 1 when either file would change
  python3 scripts/ci/system_map.py --counts         print only the one-line counts (the weekly commit message)
  python3 scripts/ci/system_map.py --summary FILE   also append the run summary (markdown) to FILE
  --root DIR                                        the repo (default: the current folder)

Reads the files git tracks and docs/system-map/features.json. Never writes features.json, journeys/ or any other
map file. No date in the output: the same commit always gives the same bytes. Python 3 standard library, seconds.
Runs in .github/workflows/system-map.yml. Tests: scripts/ci/test_system_map.py (the build check runs them).
"""
from __future__ import annotations

import json
import os
import posixpath
import re
import subprocess
import sys
from collections import Counter, defaultdict

MAP_DIR = "docs/system-map"
FEATURES = MAP_DIR + "/features.json"
GAPS_JSON = MAP_DIR + "/gaps.json"
GAPS_MD = MAP_DIR + "/GAPS.md"
MAX_HOPS = 4
MAX_FEATURES = 25
MAX_VIA = 10
NOT_A_FEATURE = "not-a-feature"

# App code: the folders of the Nov 2026 audit (docs/system-map/_tools/sources.mjs) plus what it missed (packages/,
# supabase/functions/, apps/mobile/plugins/, apps/mobile/index.js, Worker settings, .github/actions/).
# (folder or file, area name, file kinds); the longest match wins.
CODE = re.compile(r"\.(ts|tsx|js|jsx|mjs|cjs|kt|java|swift|html|css)$")
SQL = re.compile(r"\.sql$")
YAML = re.compile(r"\.ya?ml$")
ROBOT = re.compile(r"\.(ya?ml|js|mjs|cjs|ts|sh|py)$")
SERVER = re.compile(r"\.(ts|tsx|js|jsx|mjs|cjs|html|css)$|(^|/)wrangler\.(jsonc?|toml)$")
WRANGLER = re.compile(r"(^|/)wrangler\.(jsonc?|toml)$")
AREAS = [
    ("apps/mobile/src/", "Member app", CODE),
    ("apps/mobile/index.js", "Member app", CODE),
    ("apps/mobile/plugins/", "Member app build plugins", CODE),
    ("apps/mobile/modules/", "Member app native modules", CODE),
    ("apps/mobile/android/app/src/main/", "Member app Android", CODE),
    ("apps/mobile/android/wear/src/main/", "Watch app (Wear OS)", CODE),
    ("apps/dashboard/src/", "Gym panel", CODE),
    ("apps/dashboard/public/", "Website pages", CODE),
    ("apps/hq/public/", "HQ", CODE),
    ("deploy/panel/migrations/", "Website database changes (D1)", SQL),
    ("deploy/panel/", "Panel server", SERVER),
    ("deploy/hq/", "HQ server", SERVER),
    ("deploy/gate/", "Gate server", SERVER),
    ("deploy/mail/", "Mail server", SERVER),  # R-1196
    ("supabase/migrations/", "Database changes (Supabase)", SQL),
    ("supabase/functions/", "Server functions (Supabase)", CODE),
    ("packages/", "Shared code", CODE),
    (".github/workflows/", "Build and test robots", YAML),
    (".github/actions/", "Build and test robots", ROBOT),
]
AREA_ORDER = list(dict.fromkeys(a[1] for a in AREAS))
# Never app code, and never a file that uses app code: tests, test data, build output, installed packages.
SKIP_DIRS = {"node_modules", "build", "dist", ".gradle", "vendor", "__tests__", "__mocks__", "test", "tests",
             "androidTest", "e2e", "e2e-live"}
TEST_FILE = re.compile(r"\.(test|spec)\.[cm]?[jt]sx?$|Test\.kt$|\.check\.mjs$")
USER_ROOTS = ("apps/", "packages/", "deploy/", "supabase/")
NOT_USERS = ("apps/mobile/qa/",)  # the phone-test robot's own scripts
SCRIPT = re.compile(r"\.(ts|tsx|js|jsx|mjs|cjs)$")
NO_LINKS = re.compile(r"\.(kt|java|swift)$")
ROUTES = "apps/mobile/src/app/"  # the member app's router: a file's path is its screen's address

# Comments and strings in the order they appear, so a "/*" inside a // comment or a string never starts a comment.
CODE_TOKENS = re.compile(r"""//[^\n]*|/\*.*?\*/|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`""", re.S)
IMPORTS = [
    re.compile(r"""\bfrom\s*['"]([^'"\n]+)['"]"""),                         # import x from '..', export * from '..'
    re.compile(r"""\bimport\s*\(\s*['"]([^'"\n]+)['"]\s*\)"""),             # import('..')
    re.compile(r"""(?:^|[;{}]|\s)import\s+['"]([^'"\n]+)['"]""", re.M),     # import '..'
    re.compile(r"""\brequire\s*\(\s*['"]([^'"\n]+)['"]\s*\)"""),            # require('..')
    re.compile(r"""\bregister\s*\(\s*['"]([^'"\n]+\.m?js)['"]"""),          # serviceWorker.register('/sw.js')
]
HTML_LINK = re.compile(r"""\b(?:src|href)\s*=\s*['"]([^'"#?\s]+)""", re.I)
PATH_TEXT = re.compile(r"""['"`](/[^'"`\s?#]*)""")                           # '/member/' + id, `/x/${id}`
FUNCTION_CALL = re.compile(r"""functions\.invoke\(\s*['"]([\w-]+)['"]|/functions/v1/([\w-]+)""")
WRANGLER_MAIN = re.compile(r'''"main"\s*:\s*"([^"]+)"|^\s*main\s*=\s*"([^"]+)"''', re.M)
EXTS = ("", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs")
INDEX = ("/index.ts", "/index.tsx", "/index.js", "/index.jsx", "/index.mjs")

# Database changes. A function counts when a change defines, changes, drops or comments on it; a trigger's
# "execute function" is a call. A table or view counts only when some change of the same database creates one by
# that name, and only where a change creates, alters, drops, writes, references, indexes, grants or sets a policy on
# it; plain reads ("from", "join"), aliases ("m.id") and comments never count.
SQL_COMMENT = re.compile(r"--[^\n]*|/\*.*?\*/", re.S)
NAME = r"""((?:"?[A-Za-z_]\w*"?\.)?"?[A-Za-z_]\w*"?)"""
SQL_DEFINE = re.compile(r"\bcreate\s+(?:or\s+replace\s+)?(?:unlogged\s+|materialized\s+)?"
                        r"(?:table|view)\s+(?:if\s+not\s+exists\s+)?" + NAME, re.I)  # temp tables never count
SQL_TOUCH = re.compile(r"\b(?:table|view|into|update|delete\s+from|references|on)\s+"
                       r"(?:only\s+|if\s+(?:not\s+)?exists\s+)*" + NAME, re.I)
SQL_CALL = re.compile(r"\bexecute\s+(?:function|procedure)\s+" + NAME, re.I)
SQL_FUNCTION = re.compile(r"\bfunction\s+(?:if\s+exists\s+)?" + NAME + r"\s*\(", re.I)


# ------------------------------------------------------------------------------------------------- pure rules
def area_of(path):
    """The app area of a tracked file, or None when it is not app code. PURE."""
    best = None
    for prefix, name, kinds in AREAS:
        if path.startswith(prefix) and (best is None or len(prefix) > len(best[0])):
            best = (prefix, name, kinds)
    if best is None or not best[2].search(path):
        return None
    if set(path.split("/")[:-1]) & SKIP_DIRS or TEST_FILE.search(path):
        return None
    return best[1]


def is_user(path):
    """Counts as a file that can use another file: app-side code, a page or Worker settings, never a test. PURE."""
    if not path.startswith(USER_ROOTS) or path.startswith(NOT_USERS):
        return False
    if not (SCRIPT.search(path) or path.endswith(".html") or WRANGLER.search(path)):
        return False
    return not (set(path.split("/")[:-1]) & SKIP_DIRS or TEST_FILE.search(path))


def entry_file(entry):
    """A features.json "entry" value -> the file it names ("" for none); line number or range stripped. PURE."""
    return re.sub(r":\d+(-\d+)?$", "", str(entry or "").strip()).replace("\\", "/")


def read_map(features):
    """(known, targets, sourced) from features.json rows. PURE.
    known:   {file: sorted ids} every file named in any row's entry list (the impact scan's rule);
    targets: {file: sorted ids} the same without rows marked not-a-feature (what a link may offer);
    sourced: {file: sorted ids} files named in a row's "file#" sources (not-a-feature rows left out)."""
    known, targets, sourced = defaultdict(set), defaultdict(set), defaultdict(set)
    for f in features:
        if not isinstance(f, dict) or not f.get("id"):
            continue
        real = f.get("status") != NOT_A_FEATURE
        for e in f.get("entry") or []:
            p = entry_file(e)
            if p and p != "unknown":
                known[p].add(f["id"])
                if real:
                    targets[p].add(f["id"])
        for s in f.get("sources") or []:
            if real and str(s).startswith("file#"):
                sourced[entry_file(str(s)[5:])].add(f["id"])
    return ({k: sorted(v) for k, v in known.items()}, {k: sorted(v) for k, v in targets.items()},
            {k: sorted(v) for k, v in sourced.items()})


def packages_of(files, read):
    """{package name: (folder, main file)} for the workspace packages (packages/<x>/package.json). PURE."""
    out = {}
    for p in files:
        parts = p.split("/")
        if len(parts) == 3 and parts[0] == "packages" and parts[2] == "package.json":
            try:
                doc = json.loads(read(p) or "{}")
            except ValueError:
                continue
            if isinstance(doc, dict) and doc.get("name"):
                main = re.sub(r"^\./", "", str(doc.get("main") or "index.ts"))
                out[doc["name"]] = ("packages/" + parts[1], main)
    return out


def strip_comments(text):
    """Script text with its comments blanked and its strings kept. PURE."""
    return CODE_TOKENS.sub(lambda m: m.group(0) if m.group(0)[0] in "'\"`" else " ", text)


def specs_in(path, text):
    """The import or link targets one file names, unresolved (comments left out). PURE."""
    if path.endswith(".html"):
        return [m.group(1) for m in HTML_LINK.finditer(text)]
    if WRANGLER.search(path):
        return ["./" + (m.group(1) or m.group(2)) for m in WRANGLER_MAIN.finditer(text)]
    code = strip_comments(text)
    return [m.group(1) for rx in IMPORTS for m in rx.finditer(code)]


def _candidates(base):
    out = [base + e for e in EXTS] + [base + i for i in INDEX]
    m = re.match(r"(.*)\.(?:m?js|jsx)$", base)
    if m:  # a .js name written for a .ts file
        out += [m.group(1) + e for e in (".ts", ".tsx")]
    return out


def resolve(src, spec, files, packages):
    """The tracked file an import or link in `src` points at, or None. PURE."""
    spec = spec.split("?")[0].split("#")[0]
    if not spec or re.match(r"^[a-z][a-z0-9+.-]*:|^//", spec, re.I):
        return None
    bases = []
    if spec.startswith("@/assets/") and src.startswith("apps/mobile/"):
        bases.append("apps/mobile/assets/" + spec[len("@/assets/"):])
    elif spec.startswith("@/") and src.startswith("apps/mobile/"):
        bases.append("apps/mobile/src/" + spec[2:])
    elif spec.startswith("."):
        bases.append(posixpath.normpath(posixpath.join(posixpath.dirname(src), spec)))
    elif spec.startswith("/"):
        if "/public/" in src:  # a page's own site: /app.js in apps/hq/public/index.html
            bases.append(src[:src.index("/public/") + len("/public")] + spec)
        elif src.startswith("apps/"):  # an app's code naming its own site: /sw.js -> apps/<app>/public/sw.js
            bases.append("/".join(src.split("/")[:2]) + "/public" + spec)
    elif src.endswith(".html"):  # a plain name next to the page: href="style.css"
        bases.append(posixpath.normpath(posixpath.join(posixpath.dirname(src), spec)))
    else:
        for name, (folder, main) in sorted(packages.items()):
            if spec == name:
                bases.append(folder + "/" + main)
            elif spec.startswith(name + "/"):
                rest = spec[len(name) + 1:]
                bases += [folder + "/" + rest, folder + "/src/" + rest]
    for base in bases:
        if base.startswith(".."):
            continue
        for c in _candidates(base):
            if c in files:
                return c
    return None


def route_of(path):
    """A router screen's address as path parts ("*" for [id] parts), or None for a layout or a non-screen. PURE."""
    if not path.startswith(ROUTES) or not re.search(r"\.(tsx|ts|jsx|js)$", path):
        return None
    parts = re.sub(r"\.(tsx|ts|jsx|js)$", "", path[len(ROUTES):]).split("/")
    if parts[-1].startswith(("_layout", "+")):
        return None
    parts = [p for p in parts if not (p.startswith("(") and p.endswith(")"))]
    if parts and parts[-1] == "index":
        parts = parts[:-1]
    return ["*" if p.startswith("[") else p for p in parts]


def path_parts(text):
    """'/member/${id}' -> ['member', '*']; '/(tabs)/plan' -> ['plan']; '/' -> []. PURE."""
    text = re.sub(r"\$\{[^}]*\}", "*", text).rstrip("/")
    parts = text.split("/")[1:] if text else []
    return [p for p in parts if not (p.startswith("(") and p.endswith(")"))]


def route_matches(route, parts):
    return len(route) == len(parts) and all(r == "*" or p == "*" or r == p for r, p in zip(route, parts))


def users_index(files, read, packages):
    """({file: set of files that use it}, {user: number of files it uses}). PURE (read injected)."""
    fileset = set(files)
    users = defaultdict(set)
    routes = {}
    for p in files:
        r = route_of(p)
        if r is not None:
            routes[p] = r
    functions = {}
    for p in files:
        m = re.match(r"supabase/functions/([\w-]+)/index\.(ts|js)$", p)
        if m:
            functions[m.group(1)] = p
    for src in files:
        if not is_user(src):
            continue
        text = read(src)
        if not text:
            continue
        for spec in specs_in(src, text):
            target = resolve(src, spec, fileset, packages)
            if target and target != src:
                users[target].add(src)
        if not SCRIPT.search(src):
            continue
        code = strip_comments(text)
        if src.startswith("apps/mobile/") and routes:
            # "/" alone is left out: split('/') and join('/') would link the home screen to everything
            named = {tuple(path_parts(m.group(1))) for m in PATH_TEXT.finditer(code)} - {()}
            for screen, route in routes.items():
                if screen != src and any(route_matches(route, list(n)) for n in named):
                    users[screen].add(src)
        for m in FUNCTION_CALL.finditer(code):
            fn = functions.get(m.group(1) or m.group(2))
            if fn and fn != src:
                users[fn].add(src)
    uses = Counter(u for us in users.values() for u in us)
    return users, uses


def link_by_use(path, users, targets):
    """(nearest users the map knows as features, steps): up the chain of users at most MAX_HOPS steps. PURE."""
    seen, level = {path}, [path]
    for hop in range(1, MAX_HOPS + 1):
        hits, nxt = set(), []
        for g in level:
            for u in sorted(users.get(g, ())):
                if u in seen:
                    continue
                seen.add(u)
                if u in targets:
                    hits.add(u)
                else:
                    nxt.append(u)
        if hits:
            return sorted(hits), hop
        if not nxt:
            break
        level = nxt
    return [], 0


def rank(weighted):
    """[(feature ids, weight)] -> ids ordered by summed weight, then id. PURE."""
    score = defaultdict(float)
    for fids, w in weighted:
        for fid in set(fids):
            score[fid] += w
    return [fid for fid, _ in sorted(score.items(), key=lambda kv: (-round(kv[1], 9), kv[0]))]


def _name(raw):
    n = raw.replace('"', "").lower()
    return n[len("public."):] if n.startswith("public.") else n


def sql_objects(text, names):
    """(known tables or views of its database this change touches, functions it defines, changes or drops as
    "function <name>"). PURE."""
    text = SQL_CALL.sub(" ", SQL_COMMENT.sub(" ", text))
    touched = {_name(m.group(1)) for m in SQL_TOUCH.finditer(text)}
    # pg_temp.x: a helper that lives only while the change runs, so sharing its name means nothing
    funcs = {"function " + n for n in (_name(m.group(1)) for m in SQL_FUNCTION.finditer(text))
             if not n.startswith("pg_temp.")}
    return sorted(touched & names), sorted(funcs)


def db_of(path):
    return "d1" if path.startswith("deploy/panel/migrations/") else "supabase"


def why_unlinked(path, users):
    """The reason a file with no link needs a person. PURE."""
    if NO_LINKS.search(path):
        return "Kotlin, Java or Swift file: no import links are followed"
    if path.startswith(".github/"):
        return "build or test robot: a script cannot tell its features"
    if path.startswith("apps/mobile/plugins/"):
        return "build plugin named in app.json: a script cannot tell its features"
    if path.startswith(ROUTES) and re.search(r"/_layout\.[jt]sx?$", path):
        return "router layout file: a script cannot tell its features"
    if users.get(path):
        return f"the files that use it are not in the map either ({MAX_HOPS} steps checked)"
    if route_of(path) is not None:
        return "router screen: no app code opens its path"
    if path.startswith("supabase/functions/"):
        return "server function: no app code calls it by name"
    if WRANGLER.search(path):
        return "Worker settings: a script cannot tell their features"
    return "no app code imports it"


def build(files, read, features, renames=None):
    """The gap list: {"counts", "areas", "files", "gone"}. PURE (read and renames injected)."""
    files = sorted(set(files))
    known, targets, sourced = read_map(features)
    packages = packages_of(files, read)
    users, uses = users_index(files, read, packages)
    app = []
    for p in files:
        a = area_of(p)
        if a:
            app.append((p, a))

    # database changes: names each database defines, each change's objects, and which mapped changes touch what
    sql = [p for p, _ in app if p.endswith(".sql")]
    texts = {p: SQL_COMMENT.sub(" ", read(p) or "") for p in sql}
    names = defaultdict(set)
    for p in sql:
        names[db_of(p)] |= {_name(m.group(1)) for m in SQL_DEFINE.finditer(texts[p])}
    objects = {p: sql_objects(texts[p], names[db_of(p)]) for p in sql}
    by_object = defaultdict(set)
    for p in sql:
        if p in targets:
            t, fn = objects[p]
            for o in t + fn:
                by_object[(db_of(p), o)].add(p)

    out, areas = {}, {name: Counter() for name in AREA_ORDER}
    for p, a in app:
        areas[a]["files"] += 1
        if p in known:
            areas[a]["in_map"] += 1
            continue
        row = {"area": a}
        if sourced.get(p):
            row.update(status="linked", how="sources", features=sourced[p][:MAX_FEATURES],
                       feature_count=len(sourced[p]))
        elif p.endswith(".sql"):
            t, fn = objects[p]
            db = db_of(p)
            shared = [o for o in fn if by_object.get((db, o))]
            if not shared:
                common = sorted((len(by_object[(db, o)]), o) for o in t if by_object.get((db, o)))
                shared = [o for n, o in common if n == common[0][0]] if common else []
            via = sorted({q for o in shared for q in by_object[(db, o)]})
            if via:
                fids = rank([(targets[q], 1.0) for q in via])
                row.update(status="linked", how="database", shared=shared[:MAX_VIA], via=via[:MAX_VIA],
                           via_count=len(via), features=fids[:MAX_FEATURES], feature_count=len(fids))
            else:
                row.update(status="needs-person", touches=(t + fn)[:MAX_VIA],
                           why="database change: no function or table shared with a database change the map knows")
        else:
            via, hops = ([], 0) if NO_LINKS.search(p) else link_by_use(p, users, targets)
            if via:
                via = sorted(via, key=lambda q: (uses[q], q))  # the user that uses the fewest files first
                fids = rank([(targets[q], 1.0 / max(1, uses[q])) for q in via])
                row.update(status="linked", how="uses", hops=hops, via=via[:MAX_VIA], via_count=len(via),
                           features=fids[:MAX_FEATURES], feature_count=len(fids))
            else:
                row.update(status="needs-person", why=why_unlinked(p, users))
        areas[a]["linked" if row["status"] == "linked" else "needs_person"] += 1
        out[p] = row

    fileset = set(files)
    gone = {}
    for p in sorted(known):
        if p not in fileset:
            g = {"features": known[p]}
            if renames and renames.get(p):
                g["renamed_to"] = renames[p]
            gone[p] = g

    total = Counter()
    for c in areas.values():
        total.update(c)
    counts = {"app_files": total["files"], "in_map": total["in_map"], "linked": total["linked"],
              "needs_person": total["needs_person"], "gone": len(gone)}
    return {"counts": counts,
            "areas": {n: {k: areas[n][k] for k in ("files", "in_map", "linked", "needs_person")}
                      for n in AREA_ORDER if areas[n]["files"]},
            "files": dict(sorted(out.items())), "gone": gone}


# ------------------------------------------------------------------------------------------------- the outputs
NOTE = ("Made by scripts/ci/system_map.py (OpenSpec change keep-system-map-current) in .github/workflows/system-map.yml"
        ", every Monday, on demand and after map edits. Never edit by hand. files[path] = an app code file no "
        "features.json entry list names: status linked (how: sources = rows naming it in their file# sources; uses "
        "= the nearest mapped files that use it, hops steps up; database = mapped database changes sharing a function"
        " or the rarest shared table) or needs-person (why). gone[path] = a file an entry list names that is no "
        "longer in the code. GAPS.md is the same list for people.")


def to_json(gaps):
    """One line per file, so a git diff stays readable. PURE."""
    doc = {"_note": NOTE, **gaps}
    parts = []
    for k, v in doc.items():
        if isinstance(v, dict) and v and k in ("areas", "files", "gone"):
            inner = ",\n".join(f"  {json.dumps(k2, ensure_ascii=False)}: "
                               f"{json.dumps(v2, ensure_ascii=False, sort_keys=True)}" for k2, v2 in v.items())
            parts.append(f"{json.dumps(k)}: {{\n{inner}\n}}")
        else:
            parts.append(f"{json.dumps(k)}: {json.dumps(v, ensure_ascii=False, sort_keys=True)}")
    return "{\n" + ",\n".join(parts) + "\n}\n"


def counts_line(gaps):
    c = gaps["counts"]
    return (f"{c['app_files']:,} app code files: {c['in_map']:,} in the map, {c['linked']:,} linked, "
            f"{c['needs_person']:,} need a person; {c['gone']:,} map entries name a file that is gone")


def _short(name, size=60):
    """A feature name cut on a whole word, with … when cut. PURE."""
    name = " ".join(name.split())
    if len(name) <= size:
        return name
    return name[:size].rsplit(" ", 1)[0].rstrip(" ,;:(-") + "…"


def _feature_text(fids, names, total, limit=5):
    shown = [f"{fid} {_short(names.get(fid, ''))}".rstrip() for fid in fids[:limit]]
    more = total - len(shown)
    return "; ".join(shown) + (f"; and {more} more" if more > 0 else "")


def _via_text(row):
    shown = ", ".join(f"`{v}`" for v in row["via"][:3])
    more = row["via_count"] - min(3, len(row["via"]))
    return shown + (f" and {more} more" if more > 0 else "")


def to_markdown(gaps, features):
    """GAPS.md: the same list for people. PURE."""
    names = {f["id"]: str(f.get("name") or "") for f in features if isinstance(f, dict) and f.get("id")}
    c = gaps["counts"]
    out = ["# What the system map does not know yet", "",
           "Made by `scripts/ci/system_map.py` in the GitHub Actions job \"System map\": every Monday at 04:00 India "
           "time, on demand, and after any change to `features.json` or `journeys/` on main. Never edit by hand. "
           "The git history of this file says when it last changed.", "",
           "The map (`features.json`, `journeys/`) was made by people and helpers: they named each feature, chose the "
           "files it uses and wrote its journeys. A script cannot do that. This page lists every app code file that "
           "no `entry` list in `features.json` names, and what a script could link it to:", "",
           "- **Linked**: the map's own sources name it, or the nearest mapped files use it (imports, page links, "
           "screen paths, server function calls), or mapped database changes share a function or a table with it. "
           "Check the link, then add the file to the right feature's `entry` list.",
           "- **Needs a person**: no link a script can find.", "",
           "How to close a gap: add the file to the `entry` list of the feature it serves (or add a new feature with "
           "its journeys). The next run drops it from this page. These counts use more folders than COVERAGE.md "
           "(shared code, server functions, build plugins, Worker settings and robot actions too).", "",
           f"**{counts_line(gaps)}.**", "",
           "| Area | Code files | In the map | Linked | Needs a person |",
           "|---|---|---|---|---|"]
    for name, a in gaps["areas"].items():
        out.append(f"| {name} | {a['files']} | {a['in_map']} | {a['linked']} | {a['needs_person']} |")
    out.append(f"| All | {c['app_files']} | {c['in_map']} | {c['linked']} | {c['needs_person']} |")

    def section(title, status):
        rows = [(p, r) for p, r in gaps["files"].items() if r["status"] == status]
        out.extend(["", f"## {title} ({len(rows)})"])
        for area in AREA_ORDER:
            part = [(p, r) for p, r in rows if r["area"] == area]
            if not part:
                continue
            out.extend(["", f"### {area} ({len(part)})", ""])
            for p, r in part:
                if status == "needs-person":
                    extra = f" Touches: {', '.join(r['touches'])}." if r.get("touches") else ""
                    out.append(f"- `{p}`: {r['why']}.{extra}")
                elif r["how"] == "sources":
                    out.append(f"- `{p}`: {_feature_text(r['features'], names, r['feature_count'])}. Named in "
                               f"their sources, not in their entry list.")
                elif r["how"] == "database":
                    out.append(f"- `{p}`: {_feature_text(r['features'], names, r['feature_count'])}. Shares "
                               f"{', '.join(r['shared'])} with {_via_text(r)}.")
                else:
                    steps = "1 step" if r["hops"] == 1 else f"{r['hops']} steps"
                    out.append(f"- `{p}`: {_feature_text(r['features'], names, r['feature_count'])}. Used by "
                               f"{_via_text(r)} ({steps} away).")

    section("Needs a person", "needs-person")
    section("Linked: check, then add to the map", "linked")
    out.extend(["", f"## Map entries that name a file that is gone ({len(gaps['gone'])})", ""])
    for p, g in gaps["gone"].items():
        moved = f" It was renamed to `{g['renamed_to']}`." if g.get("renamed_to") else ""
        out.append(f"- `{p}`: named by {', '.join(g['features'])}.{moved}")
    return "\n".join(out).rstrip("\n") + "\n"


def summary_markdown(gaps, limit=20):
    """The run summary: counts per area and the first files that need a person. PURE."""
    out = ["### System map gap list", "", counts_line(gaps) + ".", "",
           "| Area | Code files | In the map | Linked | Needs a person |", "|---|---|---|---|---|"]
    for name, a in gaps["areas"].items():
        out.append(f"| {name} | {a['files']} | {a['in_map']} | {a['linked']} | {a['needs_person']} |")
    need = [(p, r) for p, r in gaps["files"].items() if r["status"] == "needs-person"]
    if need:
        out.extend(["", f"Needs a person (first {min(limit, len(need))} of {len(need)}; all in GAPS.md):", ""])
        out += [f"- `{p}`: {r['why']}" for p, r in need[:limit]]
    return "\n".join(out) + "\n"


# ------------------------------------------------------------------------------------------------- the repo side
def git(root, *args):
    r = subprocess.run(["git", "-C", root, *args], capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode != 0:
        raise RuntimeError(f"git {' '.join(args)}: {r.stderr.strip()}")
    return r.stdout


def renamed_to(root, path):
    """The file a gone file was renamed to, from git history, or "" (deleted, or no history here)."""
    try:  # limited to the old name, a rename shows as a delete; the whole commit shows where it went
        sha = git(root, "log", "-1", "--format=%H", "--diff-filter=D", "--", path).strip()
        out = git(root, "show", "-M", "--name-status", "--format=", sha) if sha else ""
    except RuntimeError:
        return ""
    for line in out.splitlines():
        parts = line.split("\t")
        if len(parts) == 3 and parts[0].startswith("R") and parts[1] == path:
            return parts[2]
    return ""


def make(root):
    """(gaps, features) for the repo at `root`."""
    files = [p for p in git(root, "ls-files", "-z").split("\0") if p]

    def read(p):
        try:
            with open(os.path.join(root, p), encoding="utf-8", errors="replace") as f:
                return f.read()
        except OSError:
            return None

    with open(os.path.join(root, FEATURES), encoding="utf-8") as f:
        features = json.load(f)
    fileset = set(files)
    renames = {p: renamed_to(root, p) for p in read_map(features)[0] if p not in fileset}
    return build(files, read, features, renames), features


def main(argv):
    root = argv[argv.index("--root") + 1] if "--root" in argv else os.getcwd()
    gaps, features = make(root)
    if "--counts" in argv:
        print(counts_line(gaps))
        return 0
    texts = {GAPS_JSON: to_json(gaps), GAPS_MD: to_markdown(gaps, features)}
    if "--check" in argv:
        stale = []
        for rel, text in texts.items():
            try:
                with open(os.path.join(root, rel), encoding="utf-8", newline="") as f:
                    if f.read() == text:
                        continue
            except OSError:
                pass
            stale.append(rel)
        for rel in stale:
            print(f"{rel} would change: run python3 scripts/ci/system_map.py")
        if not stale:
            print("gap list is up to date: " + counts_line(gaps))
        return 1 if stale else 0
    for rel, text in texts.items():
        with open(os.path.join(root, rel), "w", encoding="utf-8", newline="\n") as f:
            f.write(text)
    print(counts_line(gaps))
    if "--summary" in argv:
        with open(argv[argv.index("--summary") + 1], "a", encoding="utf-8") as f:
            f.write(summary_markdown(gaps))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
