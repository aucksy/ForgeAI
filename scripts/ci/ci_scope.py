#!/usr/bin/env python3
"""R-887 / T-14: how much of the build check (ci.yml) a push needs.

Owner, 4 Dec 2026: "I just don't want time wasted in incorrect test cases ... whatever works to save time."
843 notes-only pushes ran the full build check (13,753 machine minutes). This script sorts a push into:

  paper  only paperwork changed: docs/** , openspec/** (plans, R-1076), a *.md file at the top of the repo,
         notes/** , and none of them is a file that a heavy step reads (READ_BY_CODE).
  flows  paperwork plus phone-test files (apps/mobile/qa/**) that no app test reads (QA_READ_BY_CODE). The phone
         lints in the cheap part of ci.yml still check them; the app's type check and unit tests have nothing new.
  full   anything else, and every case of doubt: a pull request, a manual run, a new branch, a force-push, 300 or
         more files, a GitHub API error.

A paper or flows push is LIGHT: its code is the code of the last FULL ci.yml run on this branch (the newest push run
that was not light itself, on a commit the compare API shows this push is straight ahead of, with only paperwork and
phone flows between). That run's verdict carries over:
  - the `scope` job (seconds) decides full or light and names that run (`target`);
  - the `inherit` job (light only) waits for the target run to finish (MAX_WAIT_S) and copies its built panel
    (dashboard-dist), so a deploy of this commit still finds one. Green target: the heavy steps are skipped. Red,
    cancelled, timed out or no panel copy: `ok=false`, and this run does the heavy steps itself (its own verdict).
  - `inherit` is one-at-a-time per branch (concurrency, no cancel of the running one): a burst of notes pushes keeps
    ONE machine waiting; a light run replaced while pending ends "cancelled" (never green), and a later push or a
    re-run gives that commit its verdict at once.
So a notes push can never paint a red code commit green for the release gate (scripts/ci/phone_gate.py reads ci.yml's
conclusion on the release commit; a light run still going reads as "wait") or for a deploy (get_dist reads the panel
copy of the deployed commit).

  --guard   reads the whole tree: every docs/ path, openspec/ path (R-1076), apps/mobile/qa/ path and top-level
            *.md name that code a heavy step runs writes out (not in a comment) must be in READ_BY_CODE /
            QA_READ_BY_CODE. A new reader that is not listed fails here (the T-14 risk: "the help library check
            reads notes; it failed rightly 29 times"). R-1076: every top-level folder of the repo must be in
            PAPER_DIRS or CODE_DIRS, so a new folder is sorted the day it is added.
  --inherit RUN   the inherit job: waits for RUN; writes ok=true|false to $GITHUB_OUTPUT.
  (none)    the scope job: needs GITHUB_EVENT_NAME, BEFORE, SHA, GITHUB_REF_NAME, GITHUB_RUN_ID, GITHUB_REPOSITORY,
            GITHUB_TOKEN; writes `level` (full|light) and `target` to $GITHUB_OUTPUT and a line to the run summary.

Tests: scripts/ci/test_ci_scope.py (no network, no git).
"""
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ZERO = "0" * 40
CI_WORKFLOW = "ci.yml"
DIST = "dashboard-dist"
MAX_FILES = 300
MAX_WAIT_S = 45 * 60
POLL_S = 30

# R-1076 (openspec/changes/plans-are-paperwork): openspec/ holds plans (OpenSpec changes and rules). No test, build
# or deploy step reads them (the guard proves it), so a plan push never re-tests the waiting land/ branches.
# scripts/ci/phone_gate.py (PAPERWORK_DIRS, is_build_paperwork_path) and scripts/ci/release_scope.py
# (NOTES_AND_PLANS) must call every folder here paperwork too: test_phone_gate.PlansArePaperwork checks it.
PAPER_DIRS = ("docs/", "notes/", "openspec/")
# R-1076: every other top-level folder is code (any doubt is code). The guard fails on a top-level folder that is in
# neither list (gap type NEW-FOLDER-UNSORTED).
CODE_DIRS = (".claude-plugin/", ".github/", ".maestro/", "apps/", "branding/", "deploy/", "marketing/", "packages/",
             "plugins/", "scripts/", "supabase/", "tools/")
QA_DIR = "apps/mobile/qa/"

# Paperwork that a heavy step (npm tests, builds, the crawl, the browser journeys, the database job) reads. Found by
# --guard; a prefix ending in "/" covers its folder. Keep each with the reader that needs it.
READ_BY_CODE = (
    "docs/legal/",  # apps/dashboard/test/crm/legalPages.test.ts, test/legal/dataFlows.test.ts, mobile joinSharing.test
    "docs/diet-plans/",  # apps/dashboard/test/crm/dietPlans.test.ts (SOURCES.md)
    "docs/exercise-library/",  # mobile exercisePictures.test.ts, .github/actions/exercise-pictures (repdb-match.json)
    "docs/ios/",  # apps/mobile/test/lib/r716AppleBasics.test.ts (apple-app-site-association.json), PARITY.yaml
    "docs/BACKUP-RESTORE.md",  # deploy/hq/backup.js
    "docs/gym-page/PLAN.md",  # deploy/panel/gymPageServe.js
    "docs/designs/R-637.md",  # apps/mobile/test/tracker/r637Round3.test.ts
    "docs/designs/R-750-examples.md",  # apps/mobile/test/tracker/r750CarryOver.test.ts
    "docs/system-map/findings.jsonl",  # apps/dashboard/test/legal/dataFlows.test.ts
    "docs/release/live-db.json",  # deploy/panel/helpArticles.test.mjs (R-1248: no article stays hidden after its release)
)
# Phone-test files that an app unit test reads (apps/mobile/test/**).
QA_READ_BY_CODE = (
    "apps/mobile/qa/fixtures/",  # backup/qaFixture.test.ts, tracker/routineRebuild.test.ts, v0281.test.ts
    "apps/mobile/qa/uat-bk.yaml",  # backup/qaFixture.test.ts
    "apps/mobile/qa/phase2-c.yaml",  # tracker/onePictureLook.test.ts (F597: the credit line needs an exercise with the old drawing)
    "apps/mobile/qa/uat-rel-pics-own.yaml",  # tracker/exercisePictures.test.ts (F597: "no picture frame" needs an exercise without one)
    "apps/mobile/qa/uat-rel-new-exercises.yaml",  # tracker/exercisePictures.test.ts (the same)
    "apps/mobile/qa/welcome-gym.yaml",  # onboarding/welcomeGym.test.ts
    "apps/mobile/qa/tour-first-run.yaml",  # onboarding/f446NoIntro.test.ts (R-1099: it must stay deleted)
    "apps/mobile/qa/run-device-qa.sh",  # onboarding/welcomeGym.test.ts, shop/ug4MissingServerFails.test.ts
    "apps/mobile/qa/qa_report.py",  # lib/qaExpectedErrors.test.ts, lib/qaServerFallback.test.ts
    "apps/mobile/qa/r637_targets.py",  # tracker/r637Round3.test.ts
    "apps/mobile/qa/notif.py",  # tracker/batch3ReviewFixes.test.ts, tracker/watchBridge.test.ts
    "apps/mobile/qa/run-conditions.sh",  # tracker/r637FeelReview2.test.ts, r637Round3.test.ts
    "apps/mobile/qa/uat-rel-r637-",  # tracker/r637FeelReview2, r637Round3, r637Round4 (card-row, keyboard flows)
    "apps/mobile/qa/sub-r709-pause.yaml",  # tracker/r709SlowKeys.test.ts
    "apps/mobile/qa/uat-rel-r709-",  # tracker/r709SlowKeys.test.ts (gym-code, life-a/b, machine, past, plates, set-row)
)

# What --guard reads: everything a heavy step can run. Not docs (paperwork itself), not *.md, not the phone flows (run
# by other workflows), not Python under scripts/ (the cheap part of ci.yml and other workflows run those, on every push).
SCAN_PATHS = ("apps", "deploy", "packages", "supabase", "tools", "scripts", ".github/actions", ".github/workflows/ci.yml",
              "package.json")
# R-931: scripts/ci/fixtures/ holds data copies for the CI scripts' own tests (like the .py files, never app code).
# R-993 (checker-wrong-rule TF-024 TF-038): every test-data folder of the scripts is skipped the same way
# (fixtures/, *_fixtures/, *_selftest/), so a new fixture folder can never be read as code.
SCAN_SKIP = re.compile(r"(^|/)node_modules/|\.gitignore$|^apps/mobile/qa/|\.md$|^scripts/.*\.py$|^scripts/(.*/)?[\w-]*(fixtures|selftest)/|\.(png|jpe?g|webp|gif|mp4|zip|ttf|woff2?)$")
# Lines that only look like they name a docs path: a fake phone folder in a unit test, never a repo file.
NOT_A_REPO_PATH = re.compile(r"file:///|documentDirectory|['\"]docs/['\"]")
# R-1099 12a A5.1: a ci.yml `READS:` line declares what a quick step of the check job reads. Quick steps run on every
# push, light or full, so the paths it names are not read by a heavy step.
QUICK_READS = re.compile(r"^\s*READS:\s")


# ---------------------------------------------------------------------------------------------------- the sorting
def covered(path, prefixes):
    return any(path == p or path + "/" == p or (p.endswith(("/", "-")) and path.startswith(p)) for p in prefixes)


def is_paper(path):
    if covered(path, READ_BY_CODE):
        return False
    return path.startswith(PAPER_DIRS) or ("/" not in path and path.endswith(".md"))


def is_flow(path):
    return path.startswith(QA_DIR) and not covered(path, QA_READ_BY_CODE)


def kind(path):
    return "paper" if is_paper(path) else "flows" if is_flow(path) else "full"


def classify(files):
    """files: [{'filename', 'status', 'previous_filename'?}] from GitHub's compare. Returns (level, why). PURE."""
    if not files:
        return "full", "no changed files listed"
    if len(files) >= MAX_FILES:
        return "full", f"{len(files)} files (GitHub lists at most {MAX_FILES}): cannot see them all"
    level = "paper"
    for f in files:
        names = [f.get("filename") or ""]
        if f.get("previous_filename"):
            names.append(f["previous_filename"])
        for n in names:
            k = kind(n)
            if k == "full":
                return "full", f"code: {n}"
            if k == "flows":
                level = "flows"
    return level, ("only paperwork" if level == "paper" else "only paperwork and phone-test flows")


def run_kind(jobs):
    """One ci.yml run's jobs -> 'light' (its inherit job ran), 'full' (no inherit job, or it was skipped: every run
    before R-887 and every full run since) or 'unknown' (its scope job has not finished yet). PURE."""
    by = {j.get("name"): j for j in jobs}
    scope, inherit = by.get("scope"), by.get("inherit")
    if scope is not None and scope.get("status") != "completed":
        return "unknown"
    if inherit is None or inherit.get("conclusion") == "skipped":
        return "full"
    return "light"


def wait_verdict(run, artifacts):
    """The target run now -> ('wait'|'ok'|'no', why). PURE."""
    if run.get("status") != "completed":
        return "wait", f"run {run['id']} is {run.get('status')}"
    if run.get("conclusion") != "success":
        return "no", f"run {run['id']} ended {run.get('conclusion')}"
    if not any(a.get("name") == DIST and not a.get("expired") for a in artifacts):
        return "no", f"run {run['id']} kept no {DIST}"
    return "ok", f"run {run['id']} passed"


# ---------------------------------------------------------------------------------------------------- the guard
DOCS_LIT = re.compile(r"(?<![\w.-])(?:\.\./|\./)*(docs/[\w./*-]*)")
BARE_DOCS = re.compile(r"""(['"])docs\1(?!\s*,)""")
QA_JOIN = re.compile(r"""['"]qa['"]\s*,\s*['"]([\w.*-]+)['"]""")
DOCS_JOIN = re.compile(r"""['"]docs['"]\s*,\s*['"]([\w.*-]+)['"](?:\s*,\s*['"]([\w.*-]+)['"])?""")
QA_LIT = re.compile(r"(?<![\w.-])(?:apps/mobile/|(?:\.\./)+|\./)?(qa/[\w./*-]+)")
ROOT_MD = re.compile(r"(?<![\w./-])([A-Z][\w-]*\.md)\b")
# R-1076: a plan file written out (openspec/changes/x/tasks.md), or the plan folder's bare name in quotes (a walk or a
# join over it): either one reads plans. A note at the end of a line (' # ...', ' // ...', '{/* ... */}') is not
# a read: house style cites plans there.
PLAN_LIT = re.compile(r"(?<![\w.-])(?:\.\./|\./)*(openspec/[\w./*-]*)")
BARE_PLAN = re.compile(r"""(['"])openspec\1""")
PLAN_NOTE = re.compile(r"\s(?:#|//)\s.*$|(?:^|[\s{])/\*.*?\*/")
# What --guard asks git grep for (a line must hold one of these to be read at all).
GREP = r"docs|openspec|qa/|[A-Z][A-Za-z0-9_-]*\.md"


def strip_comment(line):
    s = line.strip()
    if s.startswith(("//", "#", "*", "/*", "<!--", "--")):
        return ""
    return re.sub(r"\s//\s.*$", "", line)


def refs_in_line(path, line):
    """The repo paths one code line names (not in a comment). PURE."""
    code = strip_comment(line)
    if not code or NOT_A_REPO_PATH.search(code):
        return set()
    if path == ".github/workflows/ci.yml" and QUICK_READS.match(code):
        return set()
    out = set()
    for m in DOCS_LIT.finditer(code):
        p = m.group(1).split("*")[0].rstrip(".")
        if p and p != "docs/":
            out.add(p)
    for m in DOCS_JOIN.finditer(code):
        p = "docs/" + m.group(1) + ("/" + m.group(2) if m.group(2) else "/")
        out.add(p.split("*")[0])
    if BARE_DOCS.search(code):  # the whole docs folder by name (a walk over it): every docs file is read
        out.add("docs/")
    plan_code = PLAN_NOTE.sub("", code)  # R-1076
    for m in PLAN_LIT.finditer(plan_code):
        out.add(m.group(1).split("*")[0].rstrip("."))
    if BARE_PLAN.search(plan_code):  # the plan folder by name: every plan file is read
        out.add("openspec/")
    if path.startswith("apps/mobile/"):
        for m in QA_LIT.finditer(code):
            out.add("apps/mobile/" + m.group(1).split("*")[0])
        for m in QA_JOIN.finditer(code):  # join(__dirname, '..', '..', 'qa', 'fixtures', name)
            out.add("apps/mobile/qa/" + m.group(1).split("*")[0])
    for m in ROOT_MD.finditer(code):
        out.add(m.group(1))
    return out


def uncovered(refs, tracked):
    """Named paths a light push could change without the heavy steps seeing it. `tracked`: every file in the repo; a
    name that is no repo file (a phone folder in a unit test, help text naming README.md) is no read. PURE."""
    bad = set()
    for r in refs:
        if not any(t == r or t.startswith(r if r.endswith("/") else r + "/") for t in tracked):
            continue
        if is_flow(r) or is_paper(r):
            bad.add(r)
    return bad


def unsorted_dirs(tracked):
    """PURE. R-1076: the top-level folders of the repo (from every tracked path) that are in neither PAPER_DIRS nor
    CODE_DIRS, sorted."""
    tops = {p.split("/", 1)[0] + "/" for p in tracked if "/" in p}
    return sorted(t for t in tops if t not in PAPER_DIRS and t not in CODE_DIRS)


def guard(rev="HEAD"):
    out = subprocess.run(["git", "grep", "-I", "-n", "-E", GREP, rev, "--", *SCAN_PATHS],
                         capture_output=True, text=True, encoding="utf-8", errors="replace")
    if out.returncode not in (0, 1):
        print(out.stderr)
        return 2
    tracked = subprocess.run(["git", "ls-tree", "-r", "--name-only", rev], capture_output=True, text=True,
                             encoding="utf-8").stdout.splitlines()
    found = {}
    for raw in out.stdout.splitlines():
        rest = raw[len(rev) + 1:] if raw.startswith(rev + ":") else raw
        path, _, rest = rest.partition(":")
        _, _, line = rest.partition(":")
        if SCAN_SKIP.search(path):
            continue
        for r in refs_in_line(path, line):
            found.setdefault(r, []).append(path)
    bad = uncovered(found, tracked)
    for r in sorted(bad):
        print(f"::error::{r} is read by {sorted(set(found[r]))[:3]} but a push changing only it would skip the heavy "
              f"checks. Add it to READ_BY_CODE / QA_READ_BY_CODE in scripts/ci/ci_scope.py.")
    print(f"ci_scope guard: {len(found)} named paths read, {len(bad)} not covered")
    if any(r.startswith("openspec/") for r in bad):
        print("::error::R-1076: a line above names a plan (openspec/). If it only cites the plan (a test title, a "
              "message), cite its card number (R-...) instead. List a plan in READ_BY_CODE only when code truly "
              "reads it: then every push that changes it runs the full check.")
    loose = unsorted_dirs(tracked)
    for d in loose:
        print(f"::error::{d} is a top-level folder in neither PAPER_DIRS nor CODE_DIRS in scripts/ci/ci_scope.py. Add "
              f"it to CODE_DIRS (any doubt is code), or to PAPER_DIRS only when no test, build or deploy step reads it.")
    print(f"ci_scope guard: {len(loose)} top-level folders in neither list (R-1076)")
    return 1 if bad or loose else 0


# ---------------------------------------------------------------------------------------------------- CI mode
def api(path):
    req = urllib.request.Request(f"https://api.github.com/repos/{os.environ['GITHUB_REPOSITORY']}{path}",
                                 headers={"Authorization": f"Bearer {os.environ['GITHUB_TOKEN']}",
                                          "Accept": "application/vnd.github+json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def decide(event, before, sha, branch, run_id, fetch=api, sleep=time.sleep):
    """The scope job -> (level 'full'|'light', why, target run id). Any doubt is 'full'."""
    if event != "push":
        return "full", f"event {event}: always the full check", ""
    if not before or before == ZERO:
        return "full", "a new branch (no commit before)", ""
    cmp = fetch(f"/compare/{before}...{sha}")
    if cmp.get("status") != "ahead":
        return "full", f"not a straight push from {before[:12]} (compare: {cmp.get('status')})", ""
    level, why = classify(cmp.get("files") or [])
    if level == "full":
        return level, why, ""
    # R-1076: a full run started by hand or by the landing robot (workflow_dispatch: the robot's check of a commit it
    # landed on main) counts like a push run; a pull request run tests a merge commit, never this branch's code.
    runs = fetch(f"/actions/workflows/{CI_WORKFLOW}/runs?branch={urllib.parse.quote(branch, safe='')}&per_page=50").get("workflow_runs", [])
    for r in sorted(runs, key=lambda r: r.get("id", 0), reverse=True):
        if r.get("id", 0) >= int(run_id or 0) or r.get("head_sha") == sha:
            continue  # this run, a later push, or another run of this commit
        if r.get("event", "push") not in ("push", "workflow_dispatch"):
            continue
        for _ in range(20):
            k = run_kind(fetch(f"/actions/runs/{r['id']}/jobs?per_page=50").get("jobs", []))
            if k != "unknown":
                break
            sleep(5)
        if k == "light":
            continue
        if k == "unknown":
            return "full", f"{why}, but run {r['id']} did not say whether it was light", ""
        back = fetch(f"/compare/{r['head_sha']}...{sha}")
        if back.get("status") not in ("ahead", "identical"):
            return "full", f"{why}, but the last full run {r['id']} is not on a commit before this one", ""
        lv, bwhy = classify(back.get("files") or []) if back.get("status") == "ahead" else ("paper", "")
        if lv == "full":
            return "full", f"{why}, but since the last full run {r['id']} ({r['head_sha'][:12]}) code changed: {bwhy}", ""
        return "light", f"{why}; its code was checked by run {r['id']} ({r['head_sha'][:12]})", str(r["id"])
    return "full", f"{why}, but no earlier full run was found on {branch}", ""


def inherit(target, fetch=api, sleep=time.sleep, now=time.monotonic):
    """The inherit job -> (ok bool, why)."""
    start = now()
    while True:
        run = fetch(f"/actions/runs/{target}")
        arts = fetch(f"/actions/runs/{target}/artifacts?per_page=100").get("artifacts", []) \
            if run.get("status") == "completed" else []
        v, why = wait_verdict(run, arts)
        if v != "wait":
            return v == "ok", why
        if now() - start > MAX_WAIT_S:
            return False, f"{why} after {MAX_WAIT_S // 60} minutes"
        print(f"waiting: {why}", flush=True)
        sleep(POLL_S)


def write(name, text):
    if os.environ.get(name):
        with open(os.environ[name], "a", encoding="utf-8") as fh:
            fh.write(text)


def main(argv):
    if "--guard" in argv:
        rev = argv[argv.index("--rev") + 1] if "--rev" in argv else "HEAD"
        return guard(rev)
    env = os.environ.get
    if "--inherit" in argv:
        target = argv[argv.index("--inherit") + 1]
        try:
            ok, why = inherit(target)
        except (urllib.error.URLError, KeyError, ValueError, TimeoutError) as e:
            ok, why = False, f"could not ask GitHub ({e})"
        print(f"ok={str(ok).lower()}: {why}")
        write("GITHUB_OUTPUT", f"ok={str(ok).lower()}\n")
        write("GITHUB_STEP_SUMMARY", f"### Carried over from run {target}: **{'yes' if ok else 'no'}**\n\n{why}"
              + ("" if ok else ". This run does the heavy checks itself.") + "\n")
        return 0
    try:
        level, why, target = decide(env("GITHUB_EVENT_NAME", ""), env("BEFORE", ""), env("SHA", ""),
                                    env("GITHUB_REF_NAME", ""), env("GITHUB_RUN_ID", "0"))
    except (urllib.error.URLError, KeyError, ValueError, TimeoutError) as e:
        level, why, target = "full", f"could not ask GitHub ({e}): full check", ""
    print(f"level={level}: {why}")
    write("GITHUB_OUTPUT", f"level={level}\ntarget={target}\n")
    write("GITHUB_STEP_SUMMARY", f"### Build check scope: **{level}**\n\n{why}\n\n"
          + ("" if level == "full" else "Heavy steps (npm ci, type checks, unit tests, panel and HQ tests, dashboard build, "
             f"crawl, browser journeys, database job) run only if run {target} did not pass.\n"))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
