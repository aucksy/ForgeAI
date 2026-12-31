#!/usr/bin/env python3
"""The quick CI checks, run by git BEFORE every push (R-993, owner 11 Dec 2026: "a fault is closed only when its lock
is built and runs before push").

Why: by 11 Dec 2026 the fault log (docs/qa/test-faults.jsonl) held 14 reds of cause lint-not-run-before-push, 5 of
card-paperwork and 4 of checker-wrong-rule: each a check of ci.yml's `check` job that runs in seconds on the laptop
but was first run in the cloud, after the push, on main. precommit_fast.py (R-898) covered a few of them and was
never wired to anything. This is the lock:

  1. git runs scripts/githooks/pre-push (core.hooksPath=scripts/githooks; set once per clone, see docs/LANDING.md),
     which runs this with git's push lines on stdin.
  2. A push to main: land.py direct-check first (code goes to land/<topic>; only paperwork, or a commit that says
     "Direct to main because: <reason>", goes straight to main). Lock for new-test-not-run-alone: a new test meets
     its first run on a land branch, where a red stops nothing but that branch.
  3. Every quick step of ci.yml's check job, READ FROM ci.yml (so a new quick lint is run here the day it is added):
     each step before "Set up Node" with a run block (left_out() names the few that are not, with the reason), and
     the node-only steps between "Set up Node" and "Install JS dependencies" when node is found. R-1099 12a A5.1: a
     step runs here only when the push changes a path in its `env: READS:` (with LINT_FILES = the push's changed
     flow files, and a STEP_TIMEOUT limit); every other step prints one line saying land CI runs it. Its past time
     here never decides (the times file is kept for information only). Run on the pushed commit with the same range
     CI uses (base = where it left origin/main). Lines that need the network (git fetch, pip install) or cannot fail
     (`|| true`) are dropped, and so are a step's self-test lines when the push changes no script under scripts/ci/.
     A dirty tree or a pushed commit that is not HEAD runs in a throw-away worktree. A clean result is remembered per
     (tree, base, these scripts) in the git folder. A push that changes a flow file runs the flow syntax check.
  3b. R-1099 12a A5.1 "Words, What's new and pinned lines" (F438 runs 50310099753, 50330925246, 50334907888, each
     found only in land CI): a push changing deploy/panel/helpArticles.js or its test runs `node --test` on the
     help-article test; a push changing apps/mobile/src/lib/whatsNew.ts runs the release-notes self-test and
     release_notes_check.py (non-strict) with app.json's version; the R-895 and R-1050 guards run as quick steps, or,
     if one ever moves after "Install JS dependencies", as their python lines with the push's base (extra_plan()).
     After a merge of main, scripts/githooks/post-merge runs the same on ORIG_HEAD..HEAD (--after-merge: prints each
     problem, never blocks; the next push does).
  4. Every new or changed test file of the push runs alone: python test files always, node --test and ONE vitest
     file (owner's laptop rule: one small test file, one worker) when node and node_modules are there; the rest is
     named, and land CI runs it before main moves.

Exit 0 = push, 1 = a check failed (each printed), 2 = refused direct push to main. A crash of this check (R-1222, 23 Dec
2026: on a full laptop it crashed and said "push allowed", also for main) stops a push to main with exit 1, "run it
again"; a push to another branch goes on with a loud line, because land CI runs every check before main moves.

  5. F614 (24 Dec 2026): the same checks can run in the cloud first (scripts/ci/quick_check.py <topic>). A push to
     check/<topic> starts none of them here; `--cloud <topic>` runs check_push() there, strict (a crash, a time-out or an
     unknown range is red). A push to land/, try/, build/ or lab/ then skips 3 and 4 when GitHub shows a green quick
     check of this exact commit and base; the fault-log holds always run here. Main and releases never skip.

Run by hand: python scripts/ci/prepush_fast.py --sha HEAD --ref refs/heads/land/x   (or --plan to list the steps)
The try-out's checks job: python3 scripts/ci/prepush_fast.py --ci-steps --base <sha>   (every step whose READS the
diff <sha>..HEAD touches, no time limit; one line per step: passed|failed; exit 1 when any failed)
Self-test: python3 -m unittest discover -s scripts/ci -p 'test_prepush_fast.py'
"""
from __future__ import annotations

import atexit
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from fnmatch import fnmatch

import quick_check

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CI = os.path.join(ROOT, ".github", "workflows", "ci.yml")
ZERO = "0" * 40
# R-1099 12a A5.1: a step that reads what the push changes runs here for up to this many seconds; a slower one is
# left to the try-out (lab/ pushes) or land CI, with one line saying so.
STEP_TIMEOUT = 60
TEST_TIMEOUT = 120
CLOUD_TIMEOUT = 240  # F614: one step on the cloud machine (the slowest took 39 s on 24 Dec 2026)
CLOUD_VITEST = 6  # F614: changed vitest files run alone there (here: one)
COPY_TIMEOUT = 300  # R-1222: making the clean copy of the pushed commit took over 60 s on a full laptop
# R-1099 (owner, 19 Dec 2026, TF-163: "planning continuously and fixing nothing"): steps NEVER left to CI for being
# slow. The check that compares tests with the changed code gets this many seconds; if it still does not finish, the
# push is stopped (it was "over 60 s here; land CI runs it", and old tests reached the cloud).
MUST_RUN = {"Flows and journeys that check what you changed (R-895)": 600,
            # TF-166 (1a, 19 Dec): the scroll lint was "over 60 s here" and its find reached CI; the words and tap
            # lints are the same kind (a phone flow against the app): never left to CI either.
            "Phone-test scroll lint": 600,
            "Phone-test words still in the app (TF-031)": 600,
            # R-1174: these self-tests were lines of the step above until 24 Dec 2026; they keep its rule and its limit.
            "Phone-run tools self-tests (R-1174)": 600,
            "Phone-run tools self-tests, part 2 (R-1174)": 600,
            "Phone-test tap lint (R-874)": 600,
            # 22 Dec 2026 (framework closing, fix 4): tests that still expect words or code this push removed.
            "Stale-test guards (R-1050)": 600}
NEAR = 0.5  # R-1174: a MUST_RUN step that used more than this part of its limit says so, before it stops a push
# Steps of the check job before "Set up Node" that are not run here, with the reason (the self-test needs one).
LEFT_OUT = {
    "Push range (R-929)": "this script works out the same range itself",
    "Phone-test files check (flow syntax)": "the pre-push runs the syntax check itself (task 5.4 (e))",
}
# Lines dropped from a step: they need the network, or they cannot fail the step.
DROP = re.compile(r"\bgit fetch\b|\bpip install\b|\|\|\s*true\s*$|^\s*echo .*GITHUB_STEP_SUMMARY")


class Unknown(Exception):
    """A ${{ }} expression this script cannot fill: add it to expand()."""


# ---------------------------------------------------------------- reading ci.yml (pure apart from the file read)

def check_steps(path=CI):
    import yaml
    with open(path, encoding="utf-8") as f:
        doc = yaml.safe_load(f)
    return doc["jobs"]["check"]["steps"]


def check_steps_before_node(path=CI):
    out = []
    for s in check_steps(path):
        if s.get("name") == "Set up Node":
            break
        if s.get("run"):
            out.append(s)
    return out


def left_out(path=CI):
    """[(step name, why)] of run steps before Node that are not run here."""
    out = []
    for s in check_steps_before_node(path):
        if s["name"] in LEFT_OUT:
            out.append((s["name"], LEFT_OUT[s["name"]]))
        elif s.get("continue-on-error"):
            out.append((s["name"], "continue-on-error in ci.yml: it only warns, so it never blocks a push"))
    return out


def quick_steps(path=CI):
    """The steps run before push, in ci.yml order."""
    skip = {n for n, _ in left_out(path)}
    out, phase = [], "python"
    for s in check_steps(path):
        name = s.get("name", "")
        if name == "Set up Node":
            phase = "node"
            continue
        if name == "Install JS dependencies":
            break
        if not s.get("run") or name in skip:
            continue
        if phase == "node":
            if not re.fullmatch(r"\s*node scripts/ci/[\w.-]+\.m?js\s*", s["run"]):
                continue
            out.append(dict(s, needs="node"))
        else:
            out.append(dict(s, needs="python"))
    return out


EXPR = re.compile(r"\$\{\{\s*(.*?)\s*\}\}")


def expand(text, ctx):
    """Fill the ${{ }} expressions CI uses in the quick steps. PURE. Unknown = Unknown (the self-test catches a new
    one before it ever reaches a push)."""
    def one(m):
        e = m.group(1)
        if e == "github.sha":
            return ctx["sha"]
        if e == "github.ref":
            return ctx["ref"]
        if e in ("github.event.before", "steps.range.outputs.base || github.event.before", "steps.range.outputs.base"):
            return ctx["base"]
        raise Unknown(e)
    return EXPR.sub(one, text or "")


def script_for(step, sha, base, ref, summary, python, lint="", drop_self_tests=False):
    """The bash text for one step. PURE. `lint` = LINT_FILES; drop_self_tests drops the step's
    `python3 -m unittest discover -s scripts/ci -p '<file>'` lines (a push that changes no script)."""
    ctx = {"sha": sha, "base": base, "ref": ref}
    lines = []
    for k, v in (step.get("env") or {}).items():
        lines.append(f"export {k}='{expand(str(v), ctx)}'")
    lines.append(f"export LINT_FILES='{lint}'")
    lines.append(f"export GITHUB_STEP_SUMMARY='{summary}' GITHUB_SHA='{sha}' GITHUB_REF='{ref}'")
    lines.append("set -eo pipefail")  # GitHub's own bash flags for a run step
    body = expand(step["run"], ctx)
    for ln in body.splitlines():
        if drop_self_tests and SELF_TEST.match(ln):
            lines.append(re.match(r"\s*", ln).group(0) + ":  # self-test left to land CI: " + ln.strip()[:60])
            continue
        if DROP.search(ln):
            lines.append(re.match(r"\s*", ln).group(0) + ":  # dropped before push: " + ln.strip()[:60])
            continue
        lines.append(re.sub(r"(?<![\w/.-])python3(?=\s)", f'"{python}"', ln))
    return "\n".join(lines) + "\n"


# ---------------------------------------------------------------- pushes and tests alone (pure)

def parse_pushes(text):
    """git's pre-push stdin -> [{sha, ref, remote_sha}] for branch pushes that send a commit. PURE. Read from the end:
    the local name may hold spaces (`HEAD^{/fix bug}`). A line it cannot read raises: it was skipped, with every check."""
    out = []
    for ln in (text or "").splitlines():
        if not ln.strip():
            continue
        p = ln.rsplit(None, 3)
        if len(p) != 4:
            raise ValueError(f"cannot read this line of git: {ln!r}")
        _, sha, ref, rsha = p
        if sha == ZERO or not ref.startswith("refs/heads/"):
            continue
        out.append({"sha": sha, "ref": ref, "remote_sha": rsha})
    return out


def to_main(ref):
    return ref in ("refs/heads/main", "refs/heads/master")


# F406 part 1 (flaky-fence-honest-results, owner's yes 16 Dec 2026): an unexplained red (verdict UNKNOWN in the fault
# log on origin/main) older than 2 days stops pushes to main and land/ branches until a chat writes its verdict. A push
# that changes the fault log goes through (it settles the row), and so do the pushes land.py exempts from its owed-lock
# hold: release branches and red-main fixes ("Fixes red: <run>" on the tip).
FAULT_LOG = "docs/qa/test-faults.jsonl"


def unknown_hold(ref, main_rows, files, tip_message, today):
    """None, or the refusal line for this push. PURE."""
    import land
    import test_faults as tf
    branch = ref[len("refs/heads/"):] if ref.startswith("refs/heads/") else ref
    if not (to_main(ref) or branch.startswith(land.LAND_PREFIX)):
        return None
    late = tf.overdue_unknowns(main_rows, today)
    if not late or FAULT_LOG in files or land.is_release_branch(branch) or land.FIXES_RED_RE.search(tip_message or ""):
        return None
    return f"Unexplained test reds: {', '.join(late)}. Write a verdict in docs/qa/test-faults.jsonl first."


def id_clash(ref, main_rows, pushed_rows, files):
    """None, or the refusal line when a push to land/ or main changes the fault log and its numbers clash with
    main's (machine-wait). PURE."""
    import land
    import test_faults as tf
    branch = ref[len("refs/heads/"):] if ref.startswith("refs/heads/") else ref
    if not (to_main(ref) or branch.startswith(land.LAND_PREFIX)) or FAULT_LOG not in files:
        return None
    probs = tf.id_problems(pushed_rows, main_rows)
    if not probs:
        return None
    return (f"prepush_fast: the push of {ref} is stopped: the fault log's numbers clash.\n  "
            + "\n  ".join(probs))


def bad_rows(ref, pushed_rows, files):
    """None, or the refusal line when a push to land/ or main changes the fault log and a row in it is not valid: the
    check job on main is red for every chat then (TF-217, TF-226, and once more on 22 Dec 2026). PURE."""
    import land
    import test_faults as tf
    branch = ref[len("refs/heads/"):] if ref.startswith("refs/heads/") else ref
    if not (to_main(ref) or branch.startswith(land.LAND_PREFIX)) or FAULT_LOG not in files:
        return None
    probs = [f"{r.get('id')}: {p}" for r in pushed_rows for p in tf.row_problems(r)]
    return (f"prepush_fast: the push of {ref} is stopped: a fault row is not valid.\n  " + "\n  ".join(probs)
            if probs else None)


PY_TEST = re.compile(r"^scripts/(.*/)?test_[^/]+\.py$")
NODE_TEST = re.compile(r"^(deploy|scripts|apps/hq/test)/.*\.test\.mjs$")
VITEST = re.compile(r"^apps/(mobile|dashboard)/.*\.test\.tsx?$")


def alone_plan(files, has_node, has_modules, most_vitest=1):
    """Which new or changed test files run alone here: {"run": [{kind, file}], "left": [files land CI runs]}. PURE."""
    run, left, vitest = [], [], 0
    for f in files:
        if PY_TEST.match(f):
            run.append({"kind": "python", "file": f})
        elif NODE_TEST.match(f):
            (run.append({"kind": "node", "file": f}) if has_node and has_modules else left.append(f))
        elif VITEST.match(f):
            if has_node and has_modules and vitest < most_vitest:
                run.append({"kind": "vitest", "file": f})
                vitest += 1
            else:
                left.append(f)
    return {"run": run, "left": left}


def needs_js(files):
    """PURE. True when a check of these changed files needs node_modules (F614: only then the cloud installs them)."""
    return any(NODE_TEST.match(f) or VITEST.match(f) or f in HELP_FILES for f in files)


# His yes, 26 Dec 2026 (question 17): two big tests stopped (runs 51862726031 and 51870917962) because parts of the gym
# panel did not fit together. What the panel's typecheck and unit tests read: src, test, the pages and the config files,
# and the worker's files; of the browser tests (e2e, e2e-live) only the shared support file. A database or phone file
# that one of its unit tests reads does not start them here: the big check does that.
PANEL = re.compile(r"^(?:apps/dashboard/(?!e2e(?:-live)?/).+\.(?:[cm]?tsx?|[cm]?js|json|html)|apps/dashboard/e2e/support\.mjs"
                   r"|packages/.+\.(?:[cm]?tsx?|[cm]?js|json)|deploy/panel/[^/]+\.(?:js|d\.ts|jsonc)|package(?:-lock)?\.json)$")


def needs_panel(files):
    """PURE. True when these changed (also removed or renamed) files can break the gym panel's typecheck or unit tests."""
    return any(PANEL.match(f) for f in files)


# 27 Dec 2026: a green quick check hid type errors of the member app; the big check found them (run 52079015274). What
# the app's typecheck reads: its own files (not the Android folder), packages/, and the server functions its tests import.
APP = re.compile(r"^(?:apps/mobile/(?!android/).+\.[cm]?tsx?|apps/mobile/(?:(?:src|test|modules)/.+|[^/]+)\.json"
                 r"|packages/.+\.(?:[cm]?tsx?|json)|supabase/functions/.+\.ts|package(?:-lock)?\.json)$")


def needs_app(files):
    """PURE. True when these changed (also removed or renamed) files can break the member app's typecheck."""
    return any(APP.match(f) for f in files)


# His yes, 29 Dec 2026 (question 81: change the tests so that they save time, with the same quality). In December about 40
# big checks of 8 to 47 minutes went red on ONE unit test of the member app, most of them an old test that nobody had
# opened. So the whole set (12,400 tests, 4 to 5 minutes) runs beside the quick checks, on a machine of its own. About 250 of these
# tests read a file outside the app (the privacy notice, the panel's shell, a workflow): a change of such a file starts it.
APP_TEST = re.compile(r"^apps/mobile/(?!android/|ios/).+\.(?:test|spec)\.[cm]?tsx?$")


def needs_app_tests(files, texts):
    """PURE. True when these changed files can turn a unit test of the member app red. texts: what those tests say."""
    if needs_app(files):
        return True
    listed = [t for t in texts if "readdir" in t]
    return any(f.rsplit("/", 1)[-1] in t for f in files for t in texts) \
        or any("/".join(f.split("/")[-3:-1]) in t for f in files if f.count("/") > 1 for t in listed)


# TF-504 (27 Dec 2026): an old server test wanted the old answer; only the whole run found it, after 25 minutes. All tests
# of the panel's and HQ's servers take 25 seconds, so they run here whenever a file they read can have changed.
SERVER = re.compile(r"^(?:deploy/|apps/hq/|scripts/(?:watch|backup)/)")


def needs_server(files):
    """PURE. True when these changed (also removed or renamed) files can break the tests of the panel's or HQ's server."""
    return needs_panel(files) or any(SERVER.match(f) for f in files)


# ---------------------------------------------------------------- doing it

def git(*args, cwd=ROOT, timeout=60):
    r = subprocess.run(["git", *args], cwd=cwd, capture_output=True, text=True, encoding="utf-8", errors="replace",
                       timeout=timeout)
    return r.stdout.strip() if r.returncode == 0 else ""


def must_git(*args, cwd=ROOT, timeout=60):
    """git() for an answer the checks stand on: an error raises (R-1222: "" read as "no file changed", so nothing ran and
    the push was called clean)."""
    r = subprocess.run(["git", *args], cwd=cwd, capture_output=True, text=True, encoding="utf-8", errors="replace",
                       timeout=timeout)
    if r.returncode != 0:
        raise RuntimeError(f"git {args[0]}: {r.stderr.strip()[-300:] or 'error ' + str(r.returncode)}")
    return r.stdout.strip()


def find_bash():
    """git's own bash (never WSL's C:\\Windows\\System32\\bash.exe)."""
    if os.name != "nt":
        return shutil.which("bash") or "/bin/bash"
    ex = git("--exec-path").replace("/", os.sep)
    if ex:
        base = ex
        for _ in range(4):
            base = os.path.dirname(base)
            for cand in (os.path.join(base, "bin", "bash.exe"), os.path.join(base, "usr", "bin", "bash.exe")):
                if os.path.isfile(cand):
                    return cand
    return shutil.which("bash") or "bash"


def find_node():
    n = shutil.which("node")
    if n:
        return n
    cand = os.path.join(os.environ.get("LOCALAPPDATA", ""), "nodejs", "node.exe")
    return cand if os.path.isfile(cand) else ""


def posix(p):
    """A Windows path as git bash reads it."""
    if os.name == "nt" and re.match(r"^[A-Za-z]:", p):
        return "/" + p[0].lower() + p[2:].replace("\\", "/")
    return p


WORKERS = 4
# A changed flow file: LINT_FILES for the flow lints (R-1099 12a A5.1 "just the changed files").
FLOW_FILE = re.compile(r"^(apps/mobile/qa|\.maestro)/.*\.yaml$")
SELF_TEST = re.compile(r"^\s*python3 -m unittest discover -s scripts/ci -p '([^']+)'\s*$")


def covers(paths, files):
    """PURE. True when one of `files` is one of `paths` (a path ending in / covers its whole folder; `*` in the last
    part matches like a shell glob)."""
    def one(f, r):
        if r.endswith("/"):
            return f.startswith(r)
        if "*" in r:
            return fnmatch(f, r) and f.count("/") == r.count("/")
        return f == r
    return any(one(f, r) for f in files for r in paths)


def step_reads(step, path=CI):
    """The paths a quick step declares in ci.yml (`env: READS:`). A step dict without env is looked up by name."""
    env = step.get("env")
    if env is None:
        env = next((s.get("env") for s in check_steps(path) if s.get("name") == step.get("name")), None)
    return str((env or {}).get("READS") or "").split()


def reads_changed(name, files, path=CI):
    """True when `files` (the push's changed paths) holds a path the step `name` (or step dict) declares in READS."""
    step = name if isinstance(name, dict) else {"name": name}
    return covers(step_reads(step, path), files)


def not_run_line(name):
    return f"{name}: not run here (it reads nothing this push changes); land CI runs it"


def on_timeout(name, ref):
    """('problem', text) for a MUST_RUN step that did not finish (the push stops), else ('skip', the CI line)."""
    if name in MUST_RUN:
        return "problem", (f"{name}: did not finish in {MUST_RUN[name]} s here, and this check is never left to CI "
                           "(R-1099). Make it faster or push fewer changes at once.")
    return "skip", timeout_line(name, ref)


def near_limit(name, took):
    """PURE. The line for a MUST_RUN step that used more than NEAR of its limit, else None (R-1174: the words check grew
    from 3 lines to 27 and nobody saw it, until it stopped three good pushes in one night)."""
    limit = MUST_RUN.get(name)
    if limit is None or took <= limit * NEAR:
        return None
    return f"NOTE {name}: used {took:.0f} of {limit} s; make it faster before it stops a push"


def timeout_line(name, ref):
    if ref.startswith("refs/heads/lab/"):
        return f"{name}: runs first in the try-out (over {STEP_TIMEOUT} s here)"
    return f"{name}: over {STEP_TIMEOUT} s here; land CI runs it"


def self_tests_line(name):
    return f"{name}: self-tests not run here (no script changed); land CI runs them"


def lint_files(files):
    """PURE. The changed flow files, space-joined, for LINT_FILES."""
    return " ".join(f for f in files if FLOW_FILE.match(f))


HELP_FILES = ("deploy/panel/helpArticles.js", "deploy/panel/helpArticles.test.mjs")
HELP_TEST = "deploy/panel/helpArticles.test.mjs"
# 25 Dec 2026 (TF-399): two branches changed the privacy notice; the join had other words than its entry in
# no-tick-needed.json, and only the whole run would have said so. The built pages have the same check.
LEGAL_PATHS = ("docs/legal/", "scripts/legal_pages.py", "apps/mobile/src/shop/joinTerms.ts")
LEGAL_PAGES = ("privacy", "terms", "data-agreement", "refund", "delivery", "contact", "about")
WHATS_NEW = "apps/mobile/src/lib/whatsNew.ts"
R895 = "Flows and journeys that check what you changed (R-895)"
R1050 = "Stale-test guards (R-1050)"


def app_version(work=ROOT):
    """expo.version of apps/mobile/app.json ("" when it cannot be read)."""
    try:
        with open(os.path.join(work, "apps", "mobile", "app.json"), encoding="utf-8") as f:
            return str(json.load(f)["expo"]["version"])
    except (OSError, ValueError, KeyError, TypeError):
        return ""


def extra_plan(files, node, version, quick_names, base, sha, path=CI):
    """(command lines, notes) for the checks chats met only in CI (R-1099 12a A5.1 "Words, What's new and pinned
    lines"). PURE apart from reading ci.yml's READS. quick_names = the steps run as quick steps (R-895 and R-1050 run
    there when they are quick; here only when they are not)."""
    files = list(files)
    cmds, notes = [], []
    if any(f in HELP_FILES for f in files):
        if node:
            cmds.append(f"node --test {HELP_TEST}")
        else:
            notes.append("help-article test: land CI runs it (node not found)")
    if any(f.startswith(LEGAL_PATHS) or f in {f"apps/dashboard/public/{p}.html" for p in LEGAL_PAGES} for f in files):
        cmds.append("python3 scripts/legal_pages.py --check")
    # TF-646 (31 Dec 2026): a new database test had limits in ms; only the whole run said so, and it cost one landing.
    if any(f.startswith("supabase/tests/") and f.endswith(".sql") for f in files):
        cmds.append("python3 -m unittest discover -s scripts/ci -p 'test_db_test_time_limits.py'")
    if WHATS_NEW in files:
        cmds.append("python3 -m unittest discover -s scripts/ci -p 'test_release_notes_check.py'")
        cmds.append(f'python3 scripts/ci/release_notes_check.py "{version}" {WHATS_NEW}')
    if R895 not in quick_names and reads_changed(R895, files, path):
        cmds.append(f"python3 scripts/ci/flows_to_check.py --gate --base {base} --head {sha}")
    if R1050 not in quick_names and reads_changed(R1050, files, path):
        cmds.append(f"python3 scripts/ci/changed_words_guard.py --base {base}")
        cmds.append(f"python3 scripts/ci/fixed_dates_guard.py --base {base}")
    return cmds, notes


def must_run_name(cmd):
    """PURE. The MUST_RUN step an extra_plan() line stands for (it runs there when the step itself is not a quick
    step), else None. Such a line gets the step's own limit and stops the push when it does not finish."""
    if "flows_to_check.py" in cmd:
        return R895
    return R1050 if "changed_words_guard.py" in cmd or "fixed_dates_guard.py" in cmd else None


def run_extra(work, files, python, node, base, sha, quick_names=None, strict=False):
    """Run extra_plan()'s lines in `work`: problem strings (notes and passes are printed). strict (the cloud): a line
    that did not finish is a problem."""
    import shlex
    ci = os.path.join(work, ".github", "workflows", "ci.yml")
    if quick_names is None:
        quick_names = [s["name"] for s in quick_steps(ci)]
    cmds, notes = extra_plan(files, node, app_version(work), quick_names, base, sha, ci)
    for n in notes:
        print(f"  {n}", flush=True)
    problems = []
    env = clean_env(node)
    for c in cmds:
        # A worktree with no node_modules (19 Dec 2026): the help-article test imports help.js, which needs the
        # panel's packages; there it failed every push with ERR_MODULE_NOT_FOUND, a red that says nothing
        # about the change.
        if c == f"node --test {HELP_TEST}" and not any(os.path.isdir(os.path.join(work, *d, "node_modules", "@anthropic-ai"))
                                                      for d in (("deploy", "panel"), ())):
            print("  help-article test: land CI runs it (deploy/panel has no node_modules here)", flush=True)
            continue
        argv = shlex.split(c)
        argv[0] = {"python3": python, "node": node}.get(argv[0], argv[0])
        name = must_run_name(c)
        rc, out = run_capture(argv, work, env, MUST_RUN[name] if name else TEST_TIMEOUT)
        if rc is None and name:
            problems.append(on_timeout(name, "")[1])
            continue
        if rc is None and strict:
            problems.append(f"{c}: did not finish in {TEST_TIMEOUT} s")
            continue
        if rc is None:
            print(f"  {c}: over {TEST_TIMEOUT} s here; land CI runs it", flush=True)
            continue
        print(f"  {'ok ' if rc == 0 else 'RED'}  {c}", flush=True)
        if rc != 0:
            problems.append(f"{c} (land CI would fail on it):\n      " + "\n      ".join(out.strip().splitlines()[-25:]))
    return problems


def after_merge(work, files, python, node, base, sha):
    """--after-merge: the checks of extra_plan() (with R-895 and R-1050 run directly) on a merge's ORIG_HEAD..HEAD.
    Prints each problem and always returns 0: a merge is never blocked; the next push is."""
    print(f"prepush_fast --after-merge (R-1099 12a): {len(files)} changed file(s) in the merge", flush=True)
    try:
        problems = run_extra(work, files, python, node, base, sha, quick_names=[])
    except Exception as e:  # noqa: BLE001 a merge must never be trapped by this hook
        print(f"  could not run the after-merge checks: {type(e).__name__}: {e}")
        return 0
    for p in problems:
        print(f"- {p}")
    if problems:
        print("prepush_fast --after-merge: the merge brought in the problems above; the next push stops on them.")
    else:
        print("prepush_fast --after-merge: clean", flush=True)
    return 0


def pick_steps(steps, node, files=()):
    """(steps to run, [(name, line)] not run, [lines] skipped for no node). R-1099 12a A5.1: a step runs when the push
    changes a path in its READS, whatever its past time; every other step gets one line naming where it runs."""
    todo, notes, no_node = [], [], []
    for s in steps:
        if not reads_changed(s, files):
            notes.append((s["name"], not_run_line(s["name"])))
        elif s["needs"] == "node" and not node:
            no_node.append(f"{s['name']}: node not found here; land CI runs it")
        else:
            todo.append(s)
    return todo, notes, no_node


def times_path():
    return os.path.join(os.path.dirname(cache_path()), "prepush-times.json")


def load_times():
    try:
        with open(times_path(), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def paper_only(files):
    """Every changed file is paperwork no check reads (ci_scope.is_paper: its guard proves docs read by code are not
    paper), so a slow lint cannot change its answer. Quick steps still run (card check, fault-log check)."""
    sys.path.insert(0, HERE)
    import ci_scope
    return bool(files) and all(ci_scope.is_paper(f) for f in files)


OWN_TEMP = "prepush-temp-"


def own_temp(day=24 * 3600):
    """The one temp folder for every program that this run starts; it goes away at the end of the run. The self-tests of
    our tools leave their folders behind: 11,250 of them filled the C drive on 29 Dec 2026 (owner: "clean it up"). A
    folder of a run that was killed goes at the next run, when it is a day old."""
    if not getattr(own_temp, "path", None) or not os.path.isdir(own_temp.path):
        root = tempfile.gettempdir()
        for name in os.listdir(root):
            old = os.path.join(root, name)
            if name.startswith(OWN_TEMP) and os.path.isdir(old) and time.time() - os.path.getmtime(old) > day:
                drop_folder(old)
        own_temp.path = tempfile.mkdtemp(prefix=OWN_TEMP)
        atexit.register(drop_folder, own_temp.path)
    return own_temp.path


def drop_folder(path):
    """Remove a folder with git repos in it (Windows keeps their files read-only). Never raises."""
    def unlock(fn, p, _):
        try:
            os.chmod(p, 0o700)
            fn(p)
        except OSError:
            pass
    shutil.rmtree(path, onerror=unlock)


def clean_env(node=""):
    """The environment for the checks: git sets GIT_DIR, GIT_INDEX_FILE and more for its hooks, and a check that makes
    its own little repo (test_release_speed, test_land) would then write into THIS repo's index. Drop them all. The hook's
    own MU_ names too (F614): a self-test must not write a line in the upload log."""
    env = {k: v for k, v in os.environ.items() if not k.upper().startswith(("GIT_", "MU_"))}
    env["PYTHONIOENCODING"] = "utf-8"
    env.update(dict.fromkeys(("TMP", "TEMP", "TMPDIR"), own_temp()))
    if node:
        env["PATH"] = os.path.dirname(node) + os.pathsep + env.get("PATH", "")
    return env


def is_python_test(path, text):
    """test_faults.py is a tool, not a test: a python test file holds unittest or pytest tests."""
    return bool(re.search(r"^\s*(import (unittest|pytest)|from (unittest|pytest)\b)", text, re.M))


def run_script(bash, text, cwd, env, timeout):
    """run_capture of a bash script given as text. R-1099 (F438, 20 Dec 2026): Git for Windows' bash cuts a
    `bash -c` script past ~8,190 characters, so the script goes in a temp file (LF endings) that bash reads."""
    fd, path = tempfile.mkstemp(prefix="ci-step-", suffix=".sh")
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(text.replace("\r\n", "\n").encode("utf-8"))
        return run_capture([bash, posix(path)], cwd, env, timeout)
    finally:
        try:
            os.remove(path)
        except OSError:
            pass


def run_capture(cmd, cwd, env, timeout):
    """(returncode, output) or (None, '') on timeout. On Windows a timeout kills the whole process tree (bash and the
    python it started), else the open pipes would keep the call waiting with no limit."""
    flags = subprocess.CREATE_NEW_PROCESS_GROUP if os.name == "nt" else 0
    p = subprocess.Popen(cmd, cwd=cwd, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
                         encoding="utf-8", errors="replace", creationflags=flags, start_new_session=os.name != "nt")
    try:
        out, _ = p.communicate(timeout=timeout)
        return p.returncode, out or ""
    except subprocess.TimeoutExpired:
        if os.name == "nt":
            subprocess.run(["taskkill", "/T", "/F", "/PID", str(p.pid)], capture_output=True)
        else:
            import signal
            try:
                os.killpg(p.pid, signal.SIGKILL)
            except OSError:
                p.kill()
        try:
            p.communicate(timeout=10)
        except subprocess.TimeoutExpired:
            pass
        return None, ""


def run_steps(work, sha, base, ref, python, node, files=(), timeout=None):
    """The quick steps whose READS this push changes, WORKERS at a time (each its own small python process). R-1099
    12a A5.1: every other step prints one line naming where it runs; a step over the time limit is left to the
    try-out (lab/) or land CI. Each run step's time is written to the times file, for information only."""
    from concurrent.futures import ThreadPoolExecutor
    timeout = STEP_TIMEOUT if timeout is None else timeout
    files = list(files)
    problems, skipped = [], []
    bash = find_bash()
    times = load_times()
    fd, summary = tempfile.mkstemp(prefix="prepush-summary-", suffix=".md")
    os.close(fd)
    env = clean_env(node)
    ci = os.path.join(work, ".github", "workflows", "ci.yml")
    todo, notes, no_node = pick_steps(quick_steps(ci), node, files)
    for name, why in left_out(ci):
        print(f"  {name}: left out here ({why}); land CI runs it", flush=True)
    for _, line in notes:
        print(f"  {line}", flush=True)
    for line in no_node:
        print(f"  {line}", flush=True)
    skipped.extend(no_node)
    lint = lint_files(files)
    no_script = not any(f.startswith("scripts/ci/") for f in files)

    def one(s):
        text = script_for(s, sha, base, ref, posix(summary), posix(python), lint=lint, drop_self_tests=no_script)
        t0 = time.time()
        rc, out = run_script(bash, text, work, env, MUST_RUN.get(s["name"], timeout))
        return s, text, (None if rc is None else (rc, out)), time.time() - t0

    try:
        with ThreadPoolExecutor(max_workers=WORKERS) as ex:
            for s, text, r, took in ex.map(one, todo):
                times[s["name"]] = round(took, 1)
                if no_script and "# self-test left to land CI" in text:
                    print(f"  {self_tests_line(s['name'])}", flush=True)
                if r is None:
                    kind, line = on_timeout(s["name"], ref)
                    print(f"  {line}", flush=True)
                    if kind == "problem":
                        problems.append(line)
                    else:
                        skipped.append(s["name"])
                    continue
                rc, out = r
                print(f"  {'ok ' if rc == 0 else 'RED'} {took:5.1f}s  {s['name']}", flush=True)
                note = near_limit(s["name"], took)
                if note:
                    print(f"  {note}", flush=True)
                if rc != 0:
                    tail = out.strip().splitlines()[-25:]
                    problems.append(f"{s['name']} (ci.yml would fail on it):\n      " + "\n      ".join(tail))
        try:
            with open(times_path(), "w", encoding="utf-8") as f:
                json.dump(times, f)
        except OSError:
            pass
    finally:
        try:
            os.remove(summary)
        except OSError:
            pass
    return problems, skipped


def syntax_plan(flows, engine, maestro_version, pin):
    """PURE. ("run", engine) or ("note", line) for the flow syntax check before the push (R-1099 12a A5.2)."""
    if not flows:
        return None
    if engine == "maestro" and pin not in (maestro_version or ""):
        return ("note", f"check-syntax: the try-out runs it (no Maestro {pin} on this laptop)")
    return ("run", engine)


def run_syntax(work, files, python, engine=None):
    """The flow syntax check on the push's changed flows: problem lines (printed notes otherwise)."""
    sys.path.insert(0, HERE)
    import flow_syntax
    flows = [f for f in files if FLOW_FILE.match(f)]
    engine, version = engine or flow_syntax.DEFAULT_ENGINE, ""
    if engine == "maestro" and shutil.which("maestro"):
        rc, version = run_capture(["maestro", "--version"], work, clean_env(), 30)
    plan = syntax_plan(flows, engine, version, flow_syntax.MAESTRO_PIN)
    if plan is None:
        return []
    if plan[0] == "note":
        print(f"  {plan[1]}", flush=True)
        return []
    rc, out = run_capture([python, os.path.join(work, "scripts", "ci", "flow_syntax.py"), "--engine", plan[1],
                           "--files", *flows], work, clean_env(), 120)
    print(f"  {'ok ' if rc == 0 else 'RED'}  flow syntax check ({len(flows)} files)", flush=True)
    return [] if rc == 0 else ["flow syntax check:\n      " + "\n      ".join((out or "").strip().splitlines()[-25:])]


def ci_steps(base, python, node="", work=ROOT):
    """--ci-steps: every quick step whose READS the diff base..HEAD touches, no time limit, LINT_FILES set. One line
    per step (passed|failed, the failed step's output under it). Returns 1 when any failed."""
    files = [f for f in git("diff", "--name-only", "--diff-filter=AMR", f"{base}..HEAD", cwd=work).splitlines() if f]
    sha = git("rev-parse", "HEAD", cwd=work)
    ref = os.environ.get("GITHUB_REF", "refs/heads/lab/ci-steps")
    todo, _, _ = pick_steps(quick_steps(os.path.join(work, ".github", "workflows", "ci.yml")), node or "node", files)
    bash, env, lint, worst = find_bash(), clean_env(node), lint_files(files), 0
    fd, summary = tempfile.mkstemp(prefix="ci-steps-summary-", suffix=".md")
    os.close(fd)
    for s in todo:
        rc, out = run_script(bash, script_for(s, sha, base, ref, posix(summary), posix(python), lint=lint),
                              work, env, None)
        print(f"{s['name']}: {'passed' if rc == 0 else 'failed'}", flush=True)
        if rc != 0:
            worst = 1
            print("\n".join("    " + ln for ln in (out or "").strip().splitlines()[-40:]), flush=True)
    return worst


def run_alone(work, files, python, node, most_vitest=1):
    has_modules = os.path.isdir(os.path.join(work, "node_modules"))
    plan = alone_plan(files, bool(node), has_modules, most_vitest)
    problems = []
    env = clean_env(node)
    for t in plan["run"]:
        f = t["file"]
        if t["kind"] == "python":
            try:
                with open(os.path.join(work, f), encoding="utf-8", errors="replace") as fh:
                    if not is_python_test(f, fh.read()):
                        continue
            except OSError:
                continue
            cmd = [python, "-m", "unittest", "discover", "-s", os.path.dirname(f), "-p", os.path.basename(f)]
            cwd = work
        elif t["kind"] == "node":
            cmd, cwd = [node, "--test", f], work
        else:
            app = f.split("/")[1]
            cmd = [node, os.path.join(work, "node_modules", "vitest", "vitest.mjs"), "run",
                   f.split("/", 2)[2], "--no-file-parallelism"]
            cwd = os.path.join(work, "apps", app)
        rc, text = run_capture(cmd, cwd, env, TEST_TIMEOUT)
        ok = rc == 0
        out = text.strip().splitlines()[-20:] if rc is not None else [f"took over {TEST_TIMEOUT} s"]
        print(f"  {'ok ' if ok else 'RED'} alone  {f}", flush=True)
        if not ok:
            problems.append(f"new or changed test {f} fails on its own:\n      " + "\n      ".join(out))
    return problems, plan["left"]


def cache_path():
    common = git("rev-parse", "--git-common-dir")
    if common and not os.path.isabs(common):
        common = os.path.join(ROOT, common)
    return os.path.join(common or tempfile.gettempdir(), "prepush-clean.json")


def cache_key(sha, base, work, ref=""):
    tree = must_git("rev-parse", f"{sha}^{{tree}}")
    me = b""
    for p in (os.path.join(work, "scripts", "ci", "prepush_fast.py"), os.path.join(work, ".github", "workflows", "ci.yml")):
        try:
            with open(p, "rb") as f:
                me += f.read()
        except OSError:
            pass
    return hashlib.sha1((tree + base + ref).encode() + me).hexdigest()


def cached(key):
    try:
        with open(cache_path(), encoding="utf-8") as f:
            return key in json.load(f)
    except (OSError, ValueError):
        return False


def remember(key):
    try:
        with open(cache_path(), encoding="utf-8") as f:
            keys = json.load(f)
    except (OSError, ValueError):
        keys = []
    keys = ([key] + [k for k in keys if k != key])[:200]
    try:
        with open(cache_path(), "w", encoding="utf-8") as f:
            json.dump(keys, f)
    except OSError:  # a full disk: the next push checks again
        pass


def make_copy(tmp, sha):
    """A clean copy of the pushed commit in `tmp`, or an error. A half-made folder is not a copy."""
    rc, out = run_capture(["git", "worktree", "add", "--detach", "--quiet", tmp, sha], ROOT, dict(os.environ), COPY_TIMEOUT)
    if rc != 0:
        why = f"over {COPY_TIMEOUT} s" if rc is None else out.strip()[-300:]
        raise RuntimeError(f"could not make a clean copy of the pushed commit ({why})")


def drop_copy(tmp):
    """Remove that copy. Never raises: the answer of the checks stands. rmtree first: `git worktree remove` follows a
    Windows junction and empties the folder that it points to; rmtree removes only the link."""
    try:
        shutil.rmtree(tmp, ignore_errors=True)
        if os.path.isdir(tmp):
            print(f"  (could not remove {tmp}; remove it later)")
        else:
            run_capture(["git", "worktree", "remove", "--force", "--force", tmp], ROOT, dict(os.environ), 120)
    except Exception as e:  # noqa: BLE001
        print(f"  (could not clear {tmp}: {type(e).__name__})")


def ci_before(ref, remote_sha, merge_base, parent, forced=False):
    """PURE. The base ci.yml's range steps read (`steps.range.outputs.base || github.event.before`), so the laptop
    runs them on the SAME range as CI (R-1099, F438 CI 50490143107): a land/ branch -> the merge base with main (the
    "Push range" step), and so does a push that moves a
    branch (forced: the replaced commit is no part of it, so its range holds what others landed on main, TF-252 day);
    any other branch -> the commit this push replaces; a new branch (before is all zeros) ->
    the parent commit, as the steps' own `base=HEAD~1` fallback does."""
    if forced or ref.startswith("refs/heads/land/"):
        return merge_base
    if remote_sha and remote_sha != ZERO:
        return remote_sha
    return parent


def quick_look(p, python):
    """The checks that need a few seconds and no program of the app, before a push to check/ (29 Dec 2026: two chats
    waited for a red cloud check because of a fault row with a wrong cause, a third because of a fixed date in its own new
    test; 30 Dec 2026: a new test that read a live list, run 52727885051). None, or what is wrong. A look that cannot answer says nothing: the cloud check still reads all of it."""
    import test_faults as tf
    sha = p["sha"]
    said = []
    try:
        base = git("merge-base", "refs/remotes/origin/main", sha)
        files = git("diff", "--name-only", "--diff-filter=AMR", f"{base}..{sha}").splitlines() if base else []
        if FAULT_LOG in files:
            # as a push to the branch it stands for: the cloud check reads it that way
            ref = quick_check.HEADS + (quick_check.pushed_as(p["ref"][len(quick_check.HEADS):]) or "")
            try:
                rows = tf.load(must_git("show", f"{sha}:{FAULT_LOG}"))
            except ValueError as e:
                rows, said = [], [f"{FAULT_LOG} cannot be read: {e}"]
            said += [x for x in (bad_rows(ref, rows, files),) if x]
        if base and git("rev-parse", "HEAD") == sha and not git("status", "--porcelain", "--untracked-files=no"):
            for tool, its_word in (("fixed_dates_guard.py", "fixed-date"), ("risky_lines.py", "risky lines:")):
                r = subprocess.run([python, "-X", "utf8", os.path.join(HERE, tool), "--base", base],
                                   cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace",
                                   env=clean_env(), timeout=40)
                if r.returncode == 1 and its_word in r.stdout:
                    said.append(r.stdout.strip()[-1500:])
    except Exception as e:  # noqa: BLE001 a look that breaks never holds a push to check/
        print(f"  (the look before the push could not finish: {type(e).__name__})", flush=True)
    return "\n".join(said) or None


def check_push(p, python, node, fetch=True, cloud=False):
    """0 = push, 1 = a check failed, 2 = refused push to main. cloud=True (F614, --cloud): the same checks on the cloud
    machine, where nothing is skipped or guessed. p["where"] says where the checks ran (the upload log reads it)."""
    sha, ref = p["sha"], p["ref"]
    p["where"] = "laptop"
    print(f"prepush_fast (R-993): {ref[len('refs/heads/'):]} at {sha[:12]}", flush=True)
    if ref.startswith(quick_check.HEADS + quick_check.CHECK) and not cloud:
        p["where"] = "cloud"
        said = quick_look(p, python)
        if said:
            print(f"prepush_fast (R-1050): the push is stopped after a look of a few seconds; the cloud check would go "
                  f"red on this:\n{said}")
            return 1
        print("  the quick checks run in the cloud (F614); nothing lands from check/", flush=True)
        return 0
    if fetch and not os.environ.get("MU_MAIN_FETCHED"):  # F614: the shared hook fetched main seconds ago
        try:
            subprocess.run(["git", "fetch", "--quiet", "origin", "+refs/heads/main:refs/remotes/origin/main"],
                           cwd=ROOT, capture_output=True, timeout=20)
        except subprocess.TimeoutExpired:
            print("  (could not fetch main in 20 s: using the local copy of origin/main)")
    # main and the cloud: an error stops the push, it never makes the range smaller
    ask = must_git if to_main(ref) or cloud else git
    base = ask("merge-base", "refs/remotes/origin/main", sha) or git("rev-parse", f"{sha}~1")
    if not base:
        raise RuntimeError("git cannot say where this push starts")
    if to_main(ref):
        dbase = p["remote_sha"] if p["remote_sha"] != ZERO else base
        r = subprocess.run([python, os.path.join(HERE, "land.py"), "direct-check", "--base", dbase, "--head", sha],
                           cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace",
                           env=clean_env())
        if r.returncode != 0:  # 2 = refused; anything else = it could not judge, so main is not risked either
            print((r.stdout + "\n" + r.stderr).strip()[-3000:])
            if r.returncode != 2:
                print("prepush_fast: the direct-to-main check could not run (above); the push to main is stopped. "
                      "Push to land/<topic> instead.")
            return 2
    files = [f for f in must_git("diff", "--name-only", "--diff-filter=AMR", f"{base}..{sha}").splitlines() if f]
    before = ci_before(ref, p["remote_sha"], base, git("rev-parse", f"{sha}~1") or base,
                       forced=cloud or p["remote_sha"] != ZERO and git("merge-base", p["remote_sha"], sha) != p["remote_sha"])
    if before != base and not git("rev-parse", "--verify", "--quiet", f"{before}^{{commit}}"):
        before = base  # the replaced commit is not here (pushed from elsewhere): the wider range, as before
    import test_faults as tf
    pushed, hold = None, None
    if FAULT_LOG in files:  # read first: main's own copy may be the broken one that this push repairs
        try:
            pushed = tf.load(must_git("show", f"{sha}:{FAULT_LOG}"))
        except ValueError as e:
            if to_main(ref):  # R-1222: nothing reads it again before it is on main
                print(f"prepush_fast (R-1222): the push is stopped: {FAULT_LOG} in this push cannot be read: {e}")
                return 1
            print(f"  (could not read {FAULT_LOG} in this push: {e})")
    try:
        main_rows = tf.load(ask("show", f"refs/remotes/origin/main:{FAULT_LOG}"))
        today = time.strftime("%Y-%m-%d", time.gmtime())
        hold = unknown_hold(ref, main_rows, files, must_git("log", "-1", "--format=%B", sha), today)
        if not hold and pushed is not None:  # machine-wait: a number main holds for another fault stops the push
            hold = id_clash(ref, main_rows, pushed, files) or bad_rows(ref, pushed, files)
    except ValueError as e:  # a broken fault log is the check job's to report; it never traps the push here
        print(f"  (could not read {FAULT_LOG} on origin/main: {e})")
    if hold:
        print(hold)
        return 1
    if not cloud and quick_check.may_use_proof(ref):
        why, run = quick_check.missing_proof(sha, base, quick_check.kind_of(ref[len(quick_check.HEADS):]))
        if run:
            p["where"] = "cloud"
            print(f"prepush_fast (F614): clean in the cloud (run {run}): this commit, this base", flush=True)
            return 0
        print(f"  not from the cloud ({why}): the checks run here", flush=True)
    head = must_git("rev-parse", "HEAD")
    dirty = must_git("status", "--porcelain", "--untracked-files=no")
    work, tmp = ROOT, None
    try:
        if head != sha or dirty:
            tmp = tempfile.mkdtemp(prefix="prepush-")
            os.rmdir(tmp)
            make_copy(tmp, sha)
            work = tmp
        key = cache_key(sha, before, work, ref)
        problems, skipped = [], []
        if cached(key):
            print("  quick checks: already clean for this exact tree and range")
        else:
            problems, skipped = run_steps(work, sha, before, ref, python, node, files,
                                          timeout=CLOUD_TIMEOUT if cloud else None)
            if cloud:
                problems += [f"{s}: did not run to its end" for s in skipped]
            problems += run_syntax(work, files, python, engine="python" if cloud else None)
            problems += run_extra(work, files, python, node, before, sha, strict=cloud)
        aprob, left = run_alone(work, files, python, node, most_vitest=CLOUD_VITEST if cloud else 1)
        problems += aprob
        if left:
            print("  new or changed tests not run alone here (land CI runs them before main moves): " + ", ".join(left))
        if problems:
            print("\nprepush_fast (R-993): the push is stopped; ci.yml would fail on these. Fix them, commit, push again:")
            print("\n".join(f"- {x}" for x in problems))
            return 1
        if not skipped:
            remember(key)
        print("prepush_fast (R-993): clean", flush=True)
        return 0
    finally:
        if tmp:
            drop_copy(tmp)


def crash_code(ref):
    """PURE. What a crash of this check means for a push: 1 = stopped (main, or the branch is not known), 0 = it goes on."""
    return 1 if not ref or to_main(ref) else 0


def guarded_push(p, python, fetch=True):
    """check_push, with one answer for every way it can crash (R-1222)."""
    try:
        return check_push(p, python, find_node(), fetch=fetch)
    except Exception as e:  # noqa: BLE001 a broken check must be seen
        why = f"{type(e).__name__}: {e}"
        if crash_code(p["ref"]):
            print(f"prepush_fast (R-993) CRASHED: {why}. The push to main is stopped: run it again. If it crashes again, "
                  "push to land/<topic>.")
        else:
            print(f"prepush_fast (R-993) CRASHED, push allowed: {why}. Land CI runs the checks before main moves.")
        return crash_code(p["ref"])


def cloud_push(topic, python, node):
    """--cloud <topic> (quick-check.yml on check/<topic>): check_push() of HEAD as a push to the branch it stands for
    (land/<topic>, or try/, build/, lab/), over all its commits since main, then the proof note. An error is not caught
    here: it ends the job red, and red is never a proof."""
    target = quick_check.pushed_as(quick_check.CHECK + topic)
    if not quick_check.TOPIC.match(topic) or not target:
        print(f"prepush_fast --cloud: not a branch topic, or a release: {topic!r}")
        return 1
    sha = must_git("rev-parse", "HEAD")
    p = {"sha": sha, "ref": quick_check.HEADS + target, "remote_sha": ZERO}
    code = check_push(p, python, node, fetch=False, cloud=True)
    if code == 0:
        print(quick_check.proof_note(sha, must_git("merge-base", "refs/remotes/origin/main", sha)), flush=True)
    return code


def python_with_yaml():
    try:
        import yaml  # noqa: F401
        return sys.executable
    except ImportError:
        return ""


def main(argv=None):
    argv = list(sys.argv[1:] if argv is None else argv)
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:  # noqa: BLE001 an old Python prints as before
        pass
    if "--plan" in argv:
        for s in quick_steps():
            print(f"{s['needs']:6} {s['name']}")
        for n, why in left_out():
            print(f"left   {n}: {why}")
        return 0
    python = python_with_yaml()
    if "--after-merge" in argv:
        if not python:
            print("prepush_fast --after-merge: this Python has no pyyaml; checks not run (the next push runs them)")
            return 0
        if not git("rev-parse", "--verify", "--quiet", "ORIG_HEAD"):
            print("prepush_fast --after-merge: no ORIG_HEAD; nothing to check")
            return 0
        files = [f for f in git("diff", "--name-only", "--diff-filter=AMR", "ORIG_HEAD..HEAD").splitlines() if f]
        return after_merge(ROOT, files, python, find_node(), git("rev-parse", "ORIG_HEAD"), git("rev-parse", "HEAD"))
    if "--ci-steps" in argv:
        return ci_steps(argv[argv.index("--base") + 1], python or sys.executable, find_node())
    if not python:
        print("prepush_fast (R-993): this Python has no pyyaml; run: python -m pip install pyyaml (the push is stopped)")
        return 1
    if "--cloud-js" in argv:
        base = must_git("merge-base", "refs/remotes/origin/main", "HEAD")
        files = must_git("diff", "--name-only", "--diff-filter=AMR", f"{base}..HEAD").splitlines()
        print("true" if needs_js(files) else "false")
        return 0
    if "--cloud-panel" in argv:
        base = must_git("merge-base", "refs/remotes/origin/main", "HEAD")
        files = must_git("diff", "--name-only", "--no-renames", f"{base}..HEAD").splitlines()
        print("true" if needs_panel(files) else "false")
        return 0
    if "--cloud-server" in argv:
        base = must_git("merge-base", "refs/remotes/origin/main", "HEAD")
        files = must_git("diff", "--name-only", "--no-renames", f"{base}..HEAD").splitlines()
        print("true" if needs_server(files) else "false")
        return 0
    if "--cloud-browser" in argv:
        base = must_git("merge-base", "refs/remotes/origin/main", "HEAD")
        files = must_git("diff", "--name-only", "--diff-filter=AMR", f"{base}..HEAD").splitlines()
        print(" ".join(quick_check.browser_tests(files)[0]))
        return 0
    if "--cloud-app" in argv:
        base = must_git("merge-base", "refs/remotes/origin/main", "HEAD")
        files = must_git("diff", "--name-only", "--no-renames", f"{base}..HEAD").splitlines()
        print("true" if needs_app(files) else "false")
        return 0
    if "--cloud-app-tests" in argv:
        base = must_git("merge-base", "refs/remotes/origin/main", "HEAD")
        files = must_git("diff", "--name-only", "--no-renames", f"{base}..HEAD").splitlines()
        texts = []
        for f in filter(APP_TEST.match, must_git("ls-files", "apps/mobile").splitlines()):
            with open(os.path.join(ROOT, f), encoding="utf-8", errors="replace") as fh:
                texts.append(fh.read())
        print("true" if needs_app_tests(files, texts) else "false")
        return 0
    if "--cloud" in argv:
        return cloud_push(argv[argv.index("--cloud") + 1], python, find_node())
    if "--sha" in argv:
        sha = git("rev-parse", argv[argv.index("--sha") + 1])
        ref = argv[argv.index("--ref") + 1] if "--ref" in argv else "refs/heads/land/manual"
        pushes = [{"sha": sha, "ref": ref, "remote_sha": ZERO}]
    else:
        pushes = parse_pushes(sys.stdin.read())
    # MU_PUSH_START (seconds) comes from the git hook only, so a run by hand or a test writes no line in the upload log.
    began, worst = os.environ.get("MU_PUSH_START", ""), 0
    for p in pushes:
        code = guarded_push(p, python, fetch="--no-fetch" not in argv)
        worst = max(worst, code)
        if began.isdigit():
            quick_check.log_row(start=int(began), end=round(time.time()), branch=p["ref"][len("refs/heads/"):],
                                sha=p["sha"], where=p.get("where", "laptop"), result="refused" if code else "clean")
    return worst


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as e:  # noqa: BLE001 the branch is not known here, so it counts as main
        print(f"prepush_fast (R-993) CRASHED: {type(e).__name__}: {e}. Nothing was checked: run it again.")
        sys.exit(1)
