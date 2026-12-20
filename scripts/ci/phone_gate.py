#!/usr/bin/env python3
"""Release gate: a release may only be built from a commit the cloud phone test passed on.

Called by .github/workflows/release-apk.yml before the Gradle build (audit QA-03).

R-890 (owner, 4 Dec 2026, "Yes to both. Go ahead"): ONE whole phone run on API 34 (RELEASE_PHONES: the
default profile; the owner-phone profile folds into it) plus the cross-role journeys. Before that, audit v2
(16 Oct 2026) asked for a WHOLE run on BOTH phones (PHONES). The two kinds (qa-device.yml run names, see run_kind):
  - "default": the emulator as it boots (411 dp, font 1.0, UTC), the phone every release was
    proven on until now ("Device QA (Android emulator ...)");
  - "owner": the owner's own phone (360 dp, font 1.3, Asia/Kolkata), where the old flows used to
    miss what sat below the screen's edge ("Device QA (owner phone, api 34 ...)").
A partial run ("(partial ...)": some parts only, or another Android version) never counts.

UAT work package 6 (17 Oct 2026): the cross-role journeys (qa-journeys.yml: member app + admin app +
live server, one business story per journey) must have passed too, by the same rules below. They
joined the gate once two runs in a row were green: 38971884985 and 38975863786 on fb94a13.

R-1069 (owner, 16 Dec 2026, F406 part 4) comes first: each phone lane starts from its NEWEST finished whole round
on an ancestor, green or red; its red parts and the parts the changes since it touch must pass in partial runs on
the release commit (nightly_lane). The paths below still count when that path does not apply.

Each phone passes when ONE of these is true:
  1. A qa-device.yml run of that kind with conclusion "success" exists for the tagged commit itself.
  2. One passed on a recent first-parent ANCESTOR (up to MAX_WALK commits back),
     AND the ancestor -> tag diff touches ONLY things that never change the installed app:
       - PROGRESS.md, CONTEXT.md, anything under docs/, notes/ or openspec/ (plans, R-1076)
       - unit tests (apps/mobile/test/**), the CI scripts (scripts/ci/**) and the journey tests
         (apps/dashboard/e2e-live/**: Playwright code that drives the admin app; never in the APK)
       - apps/mobile/app.json, where every changed line is the "version" line
     (e.g. a unit-test fix, then "bump the version, update PROGRESS", on top of the tested one).
     R-375 (owner, 6 Nov 2026, option A): phone-test files (apps/mobile/qa/**: Maestro flows and their
     scripts, never in the APK) may change too, when a PARTIAL run on API 34 on the same phone passed on
     the release commit itself (the fixed parts, rerun). The journeys accept such a change only when no
     file they use changed (xj-*, run-journeys*, the shared sub-* flows).
     (T-13, R-885, the red-round path here, was folded into R-1069 on 17 Dec 2026: see nightly_lane().)
  3. A MANUAL run (workflow_dispatch) with the input skip_phone_gate=true. Tag pushes never skip.

AND (14 Oct 2026) the build check (ci.yml: typecheck + unit tests + silent-catch ratchet) must have
passed on the commit under release; one still running is waited for (up to 25 minutes). v0.38.0
and v0.39.0 went out while ci.yml was red on their commits, because nothing here looked at it.

R-898 (owner, 4 Dec 2026: "I need the no gaps framework, but you need to optimize everything"): the release WAITS
for its proof instead of failing (every gate kept):
  - the build check: a green ci.yml on the nearest first-parent ancestor counts when everything after it is
    docs/, PROGRESS.md, CONTEXT.md or the app.json version line (stricter than the phone rule: a unit-test or
    CI-script change after it still needs its own build check). No run on the commit and none covering it: with
    CI_DISPATCH_REF set (release-apk.yml: the tag) ci.yml is started on that ref and waited for (CI_WAIT_SECONDS,
    default 60 min). Only a red result or the time limit fails.
  - a required phone or journeys run (or a partial run of that phone) queued or running on the commit is waited for
    (PHONE_WAIT_SECONDS, default 5 h, polled every PHONE_POLL_SECONDS).
  - PHONE_GATE_REPORT=<file>: what is still missing, as JSON, for release_preflight.py --dispatch.

Env: GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_SHA, GITHUB_REF, GITHUB_REF_TYPE, GITHUB_REF_NAME,
     GITHUB_EVENT_NAME, SKIP_PHONE_GATE ("true" to skip; honoured only for workflow_dispatch),
     QA_WORKFLOW (default qa-device.yml), GITHUB_STEP_SUMMARY (optional).
Exit 0 = pass, 1 = blocked.
"""
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request

API = os.environ.get("GITHUB_API_URL", "https://api.github.com")
REPO = os.environ.get("GITHUB_REPOSITORY", "")
TOKEN = os.environ.get("GITHUB_TOKEN", "")
QA_WORKFLOW = os.environ.get("QA_WORKFLOW", "qa-device.yml")
JOURNEY_WORKFLOW = os.environ.get("JOURNEY_WORKFLOW", "qa-journeys.yml")
CI_WORKFLOW = os.environ.get("CI_WORKFLOW", "ci.yml")
CI_WAIT_SECONDS = int(os.environ.get("CI_WAIT_SECONDS", "3600"))
CI_DISPATCH_REF = os.environ.get("CI_DISPATCH_REF", "")
PHONE_WAIT_SECONDS = int(os.environ.get("PHONE_WAIT_SECONDS", str(5 * 3600)))
PHONE_POLL_SECONDS = int(os.environ.get("PHONE_POLL_SECONDS", "120"))
RUNNING = ("queued", "in_progress", "waiting", "requested", "pending")
# R-898: what release_preflight.py --dispatch needs to start ({"missing": [...], "partial": {kind: only}, "ci": ...}).
REPORT = {"missing": [], "partial": {}, "ci": ""}

PAPERWORK_FILES = {"PROGRESS.md", "CONTEXT.md", "CLAUDE.md"}  # CLAUDE.md: working rules, never in the APK
# None of these is built into the APK: notes, unit tests (vitest only), the CI check scripts and the
# journey tests (Playwright for the admin app). R-407: HQ (the owner's own web panel, apps/hq + its Worker
# deploy/hq) is never built into the APK either.
# R-1076 (openspec/changes/plans-are-paperwork): plans (openspec/) and notes (notes/) are never built into anything
# either; every ci_scope.PAPER_DIRS folder is here (test_phone_gate.PlansArePaperwork).
PAPERWORK_DIRS = ("docs/", "notes/", "openspec/", "apps/mobile/test/", "scripts/ci/", "apps/dashboard/e2e-live/",
                  "apps/hq/", "deploy/hq/")
MAX_WALK = 25  # 13 Dec 2026 (owner blanket OK to change the gate): notes and card pushes after a run must not force a new run; every file in between is still checked
QA_DIR = "apps/mobile/qa/"
# R-375: what the release run says when a phone-test fix still needs its partial run (kind -> text).
PARTIAL_NEEDED = {}
APP_JSON = "apps/mobile/app.json"
VERSION_LINE = re.compile(r'^\s*"version"\s*:\s*"[^"]*"\s*,?\s*$')

lines = []


def say(msg):
    print(msg, flush=True)
    lines.append(msg)


def api(path):
    import tryout_runs  # R-1099 12a A4.7: a try-out run never counts in any gate
    req = urllib.request.Request(API + path)
    req.add_header("Accept", "application/vnd.github+json")
    req.add_header("X-GitHub-Api-Version", "2022-11-28")
    if TOKEN:
        req.add_header("Authorization", "Bearer " + TOKEN)
    with urllib.request.urlopen(req, timeout=60) as r:
        out = json.load(r)
    if isinstance(out, dict) and isinstance(out.get("workflow_runs"), list):
        out["workflow_runs"] = tryout_runs.shared(out["workflow_runs"])
    return out


def api_post(path, body):
    """POST (a workflow dispatch). Returns the HTTP status."""
    req = urllib.request.Request(API + path, data=json.dumps(body).encode(), method="POST")
    req.add_header("Accept", "application/vnd.github+json")
    req.add_header("X-GitHub-Api-Version", "2022-11-28")
    req.add_header("Content-Type", "application/json")
    if TOKEN:
        req.add_header("Authorization", "Bearer " + TOKEN)
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.status


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):  # noqa: D401 the log lives on another host: no token there
        return None


def api_text(path):
    """A text answer (a job's log)."""
    return api_bytes(path).decode("utf-8", "replace")


def api_bytes(path):
    """A raw answer (a job's log, an artifact zip). GitHub answers with a redirect to a signed address; the token
    must NOT be sent there, so the redirect is followed by hand without it."""
    req = urllib.request.Request(API + path)
    req.add_header("Accept", "application/vnd.github+json")
    if TOKEN:
        req.add_header("Authorization", "Bearer " + TOKEN)
    try:
        with urllib.request.build_opener(_NoRedirect).open(req, timeout=60) as r:
            return r.read()
    except urllib.error.HTTPError as e:
        if e.code not in (301, 302, 303, 307, 308) or not e.headers.get("Location"):
            raise
        with urllib.request.urlopen(e.headers["Location"], timeout=120) as r:
            return r.read()


def job_log(job_id):
    """The whole log of one job of a run, as text."""
    return api_text(f"/repos/{REPO}/actions/jobs/{job_id}/logs")


def job_log_or_none(job):
    """The log of one job, or None when the job was cancelled or skipped and GitHub has no log for it (HTTP 404:
    a job cancelled before a runner took it never writes one). Build find, 17 Dec 2026 (iPhone runs 50024339001 and
    49818635680): reading such a job raised and blocked the check for good. A missing piece log already means every
    part of that piece runs again (piece_red_parts, report_red_parts). Any other unreadable log still raises."""
    try:
        return job_log(job["id"])
    except urllib.error.HTTPError as e:
        if e.code == 404 and job.get("conclusion") in ("cancelled", "skipped"):
            return None
        raise


def summary(ok, headline):
    path = os.environ.get("GITHUB_STEP_SUMMARY")
    if not path:
        return
    with open(path, "a", encoding="utf-8") as f:
        f.write("## Phone-test gate: " + ("PASSED" if ok else "BLOCKED") + "\n\n")
        f.write(headline + "\n\n")
        for l in lines:
            f.write("- " + l.replace("\n", " ") + "\n")
        f.write("\n")


def tag_commit(tag, fallback):
    """The commit a tag points at. An annotated tag points at a tag object first."""
    try:
        ref = api(f"/repos/{REPO}/git/ref/tags/{tag}")
    except urllib.error.HTTPError as e:
        say(f"could not read tag {tag} ({e.code}); using GITHUB_SHA")
        return fallback
    obj = ref["object"]
    hops = 0
    while obj["type"] == "tag" and hops < 5:
        obj = api(f"/repos/{REPO}/git/tags/{obj['sha']}")["object"]
        hops += 1
    if obj["type"] != "commit":
        raise SystemExit(f"tag {tag} does not point at a commit (type {obj['type']})")
    return obj["sha"]


# The two phones a release must pass on (audit v2, 16 Oct 2026), in the order they are reported.
# The owner phone joined on 16 Oct 2026, once both whole runs were green on 77d5c5d: owner
# 38921849919 (+ Monkey), default 38921852434. The default stays too: two parallel free runs.
PHONES = ("default", "owner")
PHONE_WORDS = {
    "default": "the default emulator (profile default)",
    "owner": "the owner's phone (profile owner: 360 dp, font 1.3)",
    "journeys": "the cross-role journeys (qa-journeys.yml)",
}
# R-890. Owner, 4 Dec 2026, "Yes to both. Go ahead": ONE full phone run per release on the release build (the
# owner-phone profile folds into it, so no separate owner full run), plus the cross-role journeys once. Until then
# (audit v2, 16 Oct 2026) the owner phone's whole run was required too. Owner runs still count as runs of their own
# kind (run_kind), they just no longer stand in for, or add to, the release's phone run.
RELEASE_PHONES = ("default",)
# Everything a release needs: the release phone, then the cross-role journeys (UAT WP6).
REQUIRED = RELEASE_PHONES + ("journeys",)


def workflow_of(kind):
    return JOURNEY_WORKFLOW if kind == "journeys" else QA_WORKFLOW


def run_kind(title):
    """PURE. Which phone a qa-device.yml run proved, from its run name; None = it proves nothing.
    A PARTIAL run (`only`, or an API other than 34) ran a few parts or another Android, so it never
    opens the gate. A whole owner-profile run on API 34 is named "Device QA (owner phone, ...)";
    every other whole run is the default emulator ("Device QA (Android emulator ...)", or the
    caller's name when a release workflow calls it)."""
    t = title or ""
    if "(partial" in t:
        return None
    if "(owner phone" in t:
        return "owner"
    return "default"


def journey_run(title):
    """PURE. A run of qa-journeys.yml (its run name), or a caller's run of it."""
    return (title or "").startswith("Cross-role journeys")


def green_runs(sha, kind):
    data = api(f"/repos/{REPO}/actions/workflows/{workflow_of(kind)}/runs?head_sha={sha}&status=success&per_page=50")
    def counts(r):
        t = r.get("display_title")
        return journey_run(t) if kind == "journeys" else (not journey_run(t) and run_kind(t) == kind)
    return [r for r in data.get("workflow_runs", []) if r.get("conclusion") == "success" and r.get("head_sha") == sha
            and counts(r)]


def partial_kind(title):
    """PURE. Which phone a PARTIAL qa-device.yml run on API 34 proved ("Device QA (partial u344 u15, api 34,
    profile owner)"), or None. Used only for R-375 below: never on its own."""
    t = title or ""
    if "(partial" not in t or "api 34" not in t or journey_run(t):
        return None
    return "owner" if "profile owner" in t else "default" if "profile default" in t else None


def green_partials(sha, kind):
    data = api(f"/repos/{REPO}/actions/workflows/{QA_WORKFLOW}/runs?head_sha={sha}&status=success&per_page=50")
    return [r for r in data.get("workflow_runs", []) if r.get("conclusion") == "success" and r.get("head_sha") == sha
            and partial_kind(r.get("display_title")) == kind]


def partial_parts(title):
    """PURE. The parts a partial qa-device.yml run ran, from its name ("Device QA (partial u401,u438, api 34,
    profile owner)" -> {"u401", "u438"}). Empty when the name says none."""
    m = re.search(r"\(partial (.*?), api \d+", title or "")
    return set(m.group(1).replace(",", " ").split()) if m else set()


def parts_needed(paper):
    """flow -> the parts that run it, for every flow a changed phone-test file reaches (the file itself and
    every flow that runs it as a sub-flow; scripts/ci/flows_to_check.py). None = could not tell; then the
    R-375 rule as the owner approved it applies (any passing partial run on the release commit)."""
    try:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import flows_to_check as ftc
        reached = ftc.flows_reached(list(paper))
        pmap = ftc.part_map()
    except Exception as e:  # noqa: BLE001 said in the log; the approved R-375 rule still holds
        say(f"could not map the changed phone-test files to parts ({e}); any passing partial run counts")
        return None
    return {f: pmap[f] for f in reached if f in pmap}


def unproven(need, partials):
    """PURE. The changed flows that no passing partial run ran (none of the parts that run it), sorted."""
    ran = set()
    for r in partials:
        ran |= partial_parts(r.get("display_title"))
    return sorted(f for f, ps in need.items() if not (ps & ran))


def is_qa_flow_path(name):
    """The phone test's own files (Maestro flows, its scripts and sample data). Never built into the APK."""
    return name.startswith(QA_DIR)


def is_journey_flow(name):
    """A phone-test file the cross-role journeys also use (xj-* flows, their runner and server helper, the
    shared sub-flows). Changing one needs a fresh journeys run."""
    base = name.rsplit("/", 1)[-1]
    return base.startswith(("xj", "run-journeys", "sub-"))


def only_paperwork(base, head, build_check=False):
    """True when base...head changes only release paperwork. Strict: anything unclear is a no.
    R-375 (owner, 6 Nov 2026, option A): when the rest is paperwork and phone-test files (QA_DIR) changed
    too, the list of those files is returned instead of True; cover() then asks for a green partial run of
    the fixed parts on the release commit itself.
    R-898 build_check=True: the stricter list for the build check (is_build_paperwork_path; phone-test files,
    unit tests and CI scripts are NOT paperwork there, because ci.yml checks them)."""
    paperwork = is_build_paperwork_path if build_check else is_paperwork_path
    cmp = api(f"/repos/{REPO}/compare/{base}...{head}")
    if cmp.get("status") != "ahead" or not (1 <= (cmp.get("ahead_by") or 0) <= MAX_WALK):
        say(f"tested commit -> tag is not a short straight line (status {cmp.get('status')}, ahead_by {cmp.get('ahead_by')})")
        return False
    files = cmp.get("files") or []
    if not files or len(files) >= 300:
        say(f"compare returned {len(files)} files; cannot prove the change is paperwork only")
        return False
    ok = True
    flows = []
    for f in files:
        name, status = f.get("filename", ""), f.get("status", "")
        if not build_check and is_qa_flow_path(name) and (
                status != "renamed" or is_qa_flow_path(f.get("previous_filename") or "")):
            say(f"phone-test file: {name} ({status})")
            flows.append(name)
            continue
        if status == "renamed" and f.get("previous_filename") and not paperwork(f["previous_filename"]):
            say(f"NOT paperwork: {name} (renamed from {f['previous_filename']})")
            ok = False
            continue
        if paperwork(name):
            say(f"paperwork: {name} ({status})")
            continue
        if name == APP_JSON and status == "modified":
            patch = f.get("patch")
            if patch is None:
                say(f"NOT provable: {name} has no patch in the compare result")
                ok = False
                continue
            changed = [l[1:] for l in patch.splitlines()
                       if l[:1] in "+-" and not l.startswith("+++") and not l.startswith("---")]
            bad = [l for l in changed if not VERSION_LINE.match(l)]
            if bad or not changed:
                say(f"NOT paperwork: {name} changes more than its version line: {bad[:3]!r}")
                ok = False
            else:
                say(f"paperwork: {name} (version line only)")
            continue
        say(f"NOT paperwork: {name} ({status})")
        ok = False
    return (flows or True) if ok else False


def ci_verdict(runs):
    """'pass', 'fail' or 'wait' for the build-check runs of one commit. PURE."""
    done = [r for r in runs if r.get("status") == "completed"]
    if any(r.get("conclusion") == "success" for r in done):
        return "pass"
    if any(r.get("status") != "completed" for r in runs):
        return "wait"
    return "fail"


def ci_runs(sha):
    data = api(f"/repos/{REPO}/actions/workflows/{CI_WORKFLOW}/runs?head_sha={sha}&per_page=20")
    return [r for r in data.get("workflow_runs", []) if r.get("head_sha") == sha]


_CI_ANCESTOR = {}


def ci_ancestor(sha):
    """R-898. (commit, run) of a green build check on the nearest first-parent ancestor that has one, when
    everything after it is build paperwork (docs/, notes/, openspec/, PROGRESS.md, CONTEXT.md, the app.json version
    line); else None.
    A red or running build check on that ancestor stops the walk (it does not cover)."""
    if sha in _CI_ANCESTOR:
        return _CI_ANCESTOR[sha]
    found, cur = None, sha
    for step in range(1, MAX_WALK + 1):
        parents = [p["sha"] for p in api(f"/repos/{REPO}/commits/{cur}").get("parents", [])]
        if len(parents) != 1:
            break
        cur = parents[0]
        runs = ci_runs(cur)
        if not runs:
            continue
        if ci_verdict(runs) != "pass":
            say(f"build check on {cur[:12]} ({step} back) is not green; it does not cover this commit")
            break
        if only_paperwork(cur, sha, build_check=True) is True:
            r = next(r for r in runs if r.get("conclusion") == "success")
            say(f"build check passed on {cur[:12]} ({step} back): run {r['id']} ({r['html_url']}); everything after "
                f"it is notes, cards or the version line, so it covers this commit")
            found = (cur, r)
        else:
            say(f"build check passed on {cur[:12]} ({step} back) but code, tests or scripts changed after it")
        break
    _CI_ANCESTOR[sha] = found
    return found


_CI_STARTED = set()


def ci_dispatch(sha):
    """R-898. Start ci.yml on CI_DISPATCH_REF (once). True when started."""
    if not CI_DISPATCH_REF or sha in _CI_STARTED:
        return False
    _CI_STARTED.add(sha)
    try:
        st = api_post(f"/repos/{REPO}/actions/workflows/{CI_WORKFLOW}/dispatches", {"ref": CI_DISPATCH_REF})
    except urllib.error.HTTPError as e:
        say(f"::warning::could not start {CI_WORKFLOW} on {CI_DISPATCH_REF} ({e.code}); waiting for any run anyway")
        return False
    say(f"no build check on {sha[:12]} and none covering it: started {CI_WORKFLOW} on {CI_DISPATCH_REF} (HTTP {st})")
    return True


def ci_ok(sha):
    """The build check passed on `sha`, or (R-898) on a paperwork-only ancestor. Waits for a run still going and,
    with CI_DISPATCH_REF, starts one when there is none (up to CI_WAIT_SECONDS). Fails on red or the time limit."""
    deadline = time.time() + CI_WAIT_SECONDS
    while True:
        runs = ci_runs(sha)
        verdict = ci_verdict(runs) if runs else "none"
        if verdict == "pass":
            r = next(r for r in runs if r.get("conclusion") == "success")
            say(f"build check passed on this commit: run {r['id']} ({r['html_url']})")
            REPORT["ci"] = "pass"
            return True
        if verdict == "fail":
            say(f"::error::The build check ({CI_WORKFLOW}) did not pass on {sha[:12]}"
                f" (run {runs[0]['id']}: {runs[0].get('conclusion')}). Fix it before releasing.")
            REPORT["ci"] = "fail"
            return False
        if verdict == "none":
            if ci_ancestor(sha):
                REPORT["ci"] = "pass"
                return True
            ci_dispatch(sha)
        REPORT["ci"] = "wait" if verdict == "wait" or sha in _CI_STARTED else "none"
        if time.time() >= deadline:
            say(f"::error::The build check on {sha[:12]} "
                + ("is still running" if verdict == "wait" else "has no run") + f" after {CI_WAIT_SECONDS // 60} "
                f"minutes" + ("" if verdict == "wait" or CI_DISPATCH_REF else
                              f": start {CI_WORKFLOW} on it (release_preflight.py --dispatch does)") + ".")
            return False
        say(f"build check {'still running' if verdict == 'wait' else 'not started yet'}; waiting 30 s")
        time.sleep(30)


# R-897 (4 Dec 2026): never built into the APK or the admin app either: Android unit-test source folders of any
# module (src/test, src/testDebug, src/testRelease, src/androidTest...), the admin app's own unit tests
# (apps/dashboard/test), and CI workflows that neither build nor upload what ships. The v0.81.0 release
# copy moved one watch unit test between test folders and the gate asked for a fresh 3-hour phone run.
TEST_SOURCE_DIR = re.compile(r"^apps/mobile/(?:android|modules)/(?:.+/)?src/(?:test|androidTest)(?:[A-Z][A-Za-z]*)?/")
SHIPPING_WORKFLOWS = {".github/workflows/release-apk.yml", ".github/workflows/play-upload.yml",
                      ".github/workflows/ios-release.yml"}


def is_paperwork_path(name):
    # R-927 (6 Dec 2026): .maestro/ios/ holds the iPhone Maestro flows (ios.yml runs them on the iPhone simulator);
    # never in the Android APK, so an iPhone test push must not force a new whole Android phone run.
    return (name in PAPERWORK_FILES or name.startswith(PAPERWORK_DIRS) or name.startswith("apps/dashboard/test/")
            or name.startswith(".maestro/ios/")
            or bool(TEST_SOURCE_DIR.match(name))
            or (name.startswith(".github/workflows/") and name not in SHIPPING_WORKFLOWS))


def is_build_paperwork_path(name):
    """R-898: what the build check (ci.yml) never needs to see again: notes, cards and (R-1076) plans."""
    return name in PAPERWORK_FILES or name.startswith(("docs/", "notes/", "openspec/"))


def running_runs(sha, kind):
    """R-898. Runs of this kind (a whole run, or a partial run of that phone; the journeys) queued or running on
    `sha`: the release waits for them instead of failing."""
    data = api(f"/repos/{REPO}/actions/workflows/{workflow_of(kind)}/runs?head_sha={sha}&per_page=50")
    out = []
    for r in data.get("workflow_runs", []):
        if r.get("head_sha") != sha or r.get("status") not in RUNNING:
            continue
        t = r.get("display_title")
        if kind == "journeys" and journey_run(t):
            out.append(r)
        elif kind != "journeys" and not journey_run(t) and (run_kind(t) == kind or partial_kind(t) == kind):
            out.append(r)
    return out


def write_report(sha):
    path = os.environ.get("PHONE_GATE_REPORT")
    if path:
        with open(path, "w", encoding="utf-8") as f:
            json.dump({"sha": sha, **REPORT}, f)


# ------------------------------------------------------------------ reading a whole round's pieces and logs

PIECE = re.compile(r"^device-qa \((.+)\)$")
FAIL_FAST = "[qa] FAIL FAST"
FAILED_WORD = re.compile(r"\bFAILED\b")
RETRY_SUMMARY = re.compile(r"\bFAILED TWICE \(the first try is kept in try1/\)")
def matrix_from_plan_log(text):
    """PURE. The pieces of a whole run ([{shard, parts, only, extra}, ...]) as its plan job printed them
    (qa-device.yml 'Plan the shards': cat matrix.json), or None."""
    for line in (text or "").splitlines():
        i = line.find('{"include":')
        if i < 0:
            continue
        try:
            inc = json.loads(line[i:]).get("include")
        except ValueError:
            return None
        return inc if isinstance(inc, list) and inc else None
    return None


def piece_parts(entry):
    """PURE. Every part one piece of the matrix runs: its shard parts, its `only` list and its extras."""
    out = set()
    for key in ("parts", "only", "extra"):
        out |= set(str(entry.get(key) or "").replace(",", " ").split())
    out.discard("none")
    return out


def failed_lines(text):
    """PURE. The phone test's failure lines in a job log ("[qa] PART UA2 FAILED (uat-a2.yaml: ...)"), without the
    time stamp. The fail-fast line that follows every failure ("... (the FAILED line above)") is not one."""
    out = []
    for line in (text or "").splitlines():
        i = line.find("[qa] ")
        if i < 0:
            continue
        line = line[i:].rstrip()
        if line.startswith(FAIL_FAST) or not FAILED_WORD.search(line):
            continue
        # R-1043: the retry summary ("PART U750 FAILED TWICE (the first try is kept in try1/)") repeats the per-try
        # lines above it, which name the flow; it is not a failure of its own.
        if RETRY_SUMMARY.search(line):
            continue
        out.append(line)
    return out


REMOVED_RECORD = "docs/qa/large-text-removed.json"
def usable_partial(run):
    """PURE. A partial run that may count: same API 34 phone as named, no env row, no skipped part (R-1069 reads
    the skipped parts from its log instead: proved_parts)."""
    t = run.get("display_title") or ""
    return ", env " not in t and not run.get("skipped")


def run_jobs(run_id):
    return api(f"/repos/{REPO}/actions/runs/{run_id}/jobs?filter=latest&per_page=100").get("jobs", [])


# ------------------------------------------------------------------ R-1050: nightly-green commit + the changed parts
# Owner, 13 Dec 2026 ("Yes, build it"): (1) release from the last NIGHTLY-GREEN commit plus tests for the changes
# after it; (2) a red nightly blocks the next release until fixed; (3) a flaky test in a protected area retries once on
# a fresh phone, then blocks. Plan review (A3-A8) made it strict:
#   - (R-1069, 17 Dec 2026: the base per lane is now its NEWEST finished whole round, green or red, and its red
#     parts must pass again on the release commit: see the R-1069 section below. Flows on the fix-me list outside
#     the protected areas are still reported, not required.)
#   - the changes base..release (release_scope.py, area map release_areas.json) must be covered by green partial runs
#     on the release commit for BOTH phones; shared or native code, a file off the map, a common file, a flow no part
#     runs = this path does not apply (a whole run is needed, the older paths below still count);
#   - a protected flow red in two runs on the release commit blocks; the fix-me list's own blockers block.
NIGHTLY_LANES = ("default", "owner", "journeys")
RED_END = ("failure", "timed_out", "startup_failure")
LANE_PAGES = int(os.environ.get("LANE_PAGES", "5"))
NIGHT_BLOCK = []  # red nightly runs not fixed on the release commit (block every path)
FIXME_BLOCK = []  # the fix-me list's own blockers (block every path)


def lane_runs(lane):
    """Whole runs of this lane on main, newest first, read page by page (plan review A3: not just the newest 100)."""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import nightly
    out = []
    for page in range(1, LANE_PAGES + 1):
        rs = api(f"/repos/{REPO}/actions/workflows/{workflow_of(lane)}/runs?branch=main&per_page=100&page={page}"
                 ).get("workflow_runs", [])
        out += [r for r in rs if nightly.lane_of(r) == lane and r.get("head_branch") == "main"]
        if len(rs) < 100:
            break
    return sorted(out, key=lambda r: r.get("created_at") or "", reverse=True)


_ANC = {}


def is_ancestor(a, b):
    """True when commit a is b or an ancestor of b (the compare API: b is 'ahead' of a or 'identical')."""
    if a == b:
        return True
    if (a, b) not in _ANC:
        try:
            _ANC[(a, b)] = api(f"/repos/{REPO}/compare/{a}...{b}").get("status") in ("ahead", "identical")
        except urllib.error.HTTPError:
            _ANC[(a, b)] = False
    return _ANC[(a, b)]


def plain_green(run):
    """PURE. Green on its first attempt (plan review A8)."""
    return run.get("conclusion") == "success" and int(run.get("run_attempt") or 1) == 1


def first_try(run):
    """PURE. The run ended on its first attempt (no "Re-run failed jobs")."""
    return int(run.get("run_attempt") or 1) == 1


def covered_by(parts, partials, strict=()):
    """PURE. The parts no usable green partial run ran (sorted). '?flow' = a flow no part runs: never covered.
    G5 review: a part in `strict` (it runs a protected flow) counts only from a run green on its FIRST attempt; a
    run made green by re-running failed jobs is red then green there, never plain green."""
    strict = {p.lower() for p in strict}
    ran, ran_first = set(), set()
    for r in partials:
        if usable_partial(r):
            # R-1069: the parts the run PROVED when the gate read its log (the chain parts the runner ran first,
            # minus a part it skipped), else the parts its name lists.
            got = {p.lower() for p in (r["proved"] if "proved" in r else partial_parts(r.get("display_title")))}
            ran |= got
            if first_try(r):
                ran_first |= got - {p.lower() for p in r.get("flaky", ())}
    return sorted(p for p in parts if p.lower() not in (ran_first if p.lower() in strict else ran))


def protected_parts(pmap, cfg):
    """PURE. The parts that run at least one protected flow."""
    import release_scope as rs
    return {p for f, ps in pmap.items() if rs.is_protected_flow(f, cfg) for p in ps}


_HEADS = {}


def paperwork_heads(sha):
    """[sha, then each first-parent ancestor with only notes, cards or the version line after it] (G5 review:
    release.py adds a card-fill commit and a version-only bump, and fix-me.yml commits its list to main, so a
    partial or journeys run on the commit just before them still proves the release). Same strict test as the
    build check (only_paperwork(build_check=True)); the walk stops at the first commit that is not."""
    if sha not in _HEADS:
        out, cur = [sha], sha
        for _ in range(MAX_WALK):
            parents = [x["sha"] for x in api(f"/repos/{REPO}/commits/{cur}").get("parents", [])]
            if len(parents) != 1:
                break
            cur = parents[0]
            if only_paperwork(cur, sha, build_check=True) is not True:
                break
            out.append(cur)
        _HEADS[sha] = out
    return _HEADS[sha]


def near(fn, sha, kind):
    """fn(head, kind) over every paperwork head of sha (newest first)."""
    out = []
    for h in paperwork_heads(sha):
        out += fn(h, kind)
    return out


def red_attempts(runs_red, runs_green):
    """The red flows of each red partial run, and of each earlier attempt of a partial run green only after a
    re-run (one set per run; '?run <id>' when unreadable: a flow with no area, so protected)."""
    out = []
    for r in list(runs_red) + [g for g in runs_green if not first_try(g)]:
        rf = run_red_flows(r)
        out.append(rf if rf is not None else {f"?run {r.get('id')}"})
    return out


def protected_repeat(red_runs_flows, cfg):
    """PURE. Protected flows red in two or more runs on the release commit (owner answer 3: one retry, then block)."""
    import release_scope as rs
    count = {}
    for flows in red_runs_flows:
        for f in set(flows):
            if rs.is_protected_flow(f, cfg):
                count[f] = count.get(f, 0) + 1
    return sorted(f for f, n in count.items() if n >= 2)


def run_red_flows(run):
    """The red flows of a finished red run (its qa-labels artifact; for a run green only after a re-run, its earlier
    attempts' failed pieces). None = cannot tell (the gate then blocks, naming the run)."""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import fix_me
    import qa_label
    if run.get("conclusion") == "success":
        flows = set()
        try:
            for a in range(1, int(run.get("run_attempt") or 1)):
                flows |= {r["flow"] for r in fix_me.attempt_red_rows(sys.modules[__name__], run["id"], a) if r["flow"]}
        except Exception:  # noqa: BLE001 unreadable = cannot tell
            return None
        return flows or None
    lab = qa_label.labels_of_run(REPO, run["id"], TOKEN)
    if not lab:
        return None
    flows = fix_me.red_rows_flows(lab.get("rows", []))
    # G5 review: a red run whose labels name no flow (machine faults only, or rows with no flow) proves nothing
    # was fine: None (the gate blocks naming it), never an empty set.
    return flows or None


_SCOPE = {}


def release_scope_of(base, sha):
    if (base, sha) not in _SCOPE:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import release_scope as rs
        _SCOPE[(base, sha)] = rs.scope(base, sha)
    return _SCOPE[(base, sha)]


# ------------------------------------------------------------------ R-1069: each part's newest result (F406 part 4)
# Owner, 16 Dec 2026: "Everything should be optimized to take least amount of time during these cloud runs and these
# testing without compromising the accuracy." A phone lane starts from its NEWEST finished whole round on an ancestor,
# green or red (R-1050 took the newest round green on its first try: 8 of 37 rounds since 26 Nov, so it was often days
# old and the changes after it needed a whole new round). Whole rounds run every part to its end (qa-device.yml no
# longer sets QA_FAILFAST), so a u-part's own green end line in a red piece's log says it passed (piece_red_parts);
# every other part of a red piece, a red chain part's whole chain, and the canary after a cancelled round run again.
# Those parts, and the parts the changes since the round touch (release_scope), must pass in partial runs on the
# release commit, at most RERUN_RUNS side by side per phone; every other part counts from the round. Replaces the
# plain-green base, the reds-after-base loop and the T-13 path (R-885).
SKIPPED_NAME = re.compile(r"\[qa\] PART (\S+) SKIPPED \(partial run\)")
FLAKY_NAME = re.compile(r"\[qa\] FLAKY ([A-Za-z0-9_-]+):")
# GitHub Pro runs 40 jobs at once (18 Dec 2026): 6 partial runs per phone keep the share 3 of 20 had
RERUN_RUNS = 6  # partial runs per phone at once: each builds the app
RUN_MINUTES_MAX = 240  # one re-run longer than this (a piece stops at 330 min) = a whole round is quicker
# Minutes per part, to pack the re-runs: qa_shards.PART_MINUTES; for the whole run's own parts the shard times (the
# A..R chain ~128 min over its 22 parts, run from part A; shard 2's seven parts ~57 min; W 16 min).
CHAIN_MINUTES = 128.0
OLD_MINUTES = {"w": 16.0, **{p: 57.0 / 7 for p in "br inv invf p0 m uh ur".split()}}
UNKNOWN_MINUTES = 10.0


def round_order(run):
    """PURE. Sort key, newest code first: the round's commit time, then when the round was made."""
    return ((run.get("head_commit") or {}).get("timestamp") or "", run.get("created_at") or "")


# run-device-qa.sh upart() ends every u-part with one line of its own: green "PART <U> PASSED on its first try"
# (R-1069) or "FLAKY <U>:", red "PART <U> FAILED TWICE" or "NO RETRY <U>:". A part with no green end did not pass:
# it crashed, or it is a NO_RETRY part, or it is not a u-part, or the round is older than R-1069 (critic 5, 6).
UPART_GREEN = re.compile(r"\[qa\] (?:PART ([A-Za-z0-9_-]+) PASSED on its first try|FLAKY ([A-Za-z0-9_-]+):)")
UPART_RED = re.compile(r"\[qa\] (?:PART ([A-Za-z0-9_-]+) FAILED TWICE|NO RETRY ([A-Za-z0-9_-]+):)")
UPART_CALL = re.compile(r"\bupart (\w+) ")  # the parts the runner runs through upart() (upart_names)
# A1 (critic round 2, 17 Dec 2026): upart() leaves the run's own status as it was when a u-part ends red (the part goes
# on UPART_REDS instead), so the runner's last lines say whether anything OUTSIDE the u-parts failed: the start-up (the
# owner phone's font scale), an old part, a fixture, the run's gyms, the end-of-run crash scan. A green end line of a
# red piece is proof only when that line says 0; no such line = the runner did not finish (no crash scan ran).
OUTSIDE_LINE = re.compile(r"\[qa\] status outside the u-parts: (\d+)")
NOT_FOUND = re.compile(r"\[qa\] COMMAND NOT FOUND")  # critic round 3: the runner could not find a command or function
# D5 (owner, 17 Dec 2026: "let's ensure that's not happening"): a round whose report job failed re-runs the parts that
# job's log names, not a whole round. The report job (qa-device.yml `report`) fails on its own for: more than 2
# start-state resets in the round ("N start-state resets in this round (more than 2)": every part of each piece with a
# "START-STATE RESET n:" line runs again), a part no piece ran ("SHARD CHECK FAILED: parts never run: X Y"), and a
# piece whose evidence is wrong ("SHARD CHECK FAILED: shard S ..."; a piece that did not pass is left to
# piece_red_parts). "A shard failed" only repeats the red pieces; "shard check: every shard finished green" says its
# own checks passed (a later upload failed). Any other cause, or resets with no part check in the log (older rounds:
# that step ran only when the reset step passed), = only a whole round can tell.
# A2 (critic round 2): the job log also prints each step's script, so "A shard failed (see its summary)" is in the
# log whenever that step started; only the part check's own output (CHECK_OK or a CHECK_LINE) says it ran. B2: when a
# report step before the check failed (the evidence did not arrive), or no piece's shard-done.txt arrived, the check's
# lines name every part: that is no cause, so only a whole round (or "Re-run failed jobs" on the round) can tell.
REPORT_JOB = "report"
REPORT_LOG = "@report"  # round_reader's key for the report job's log (no piece is named with an "@")
REPORT_STEPS = "@report-steps"  # round_reader's key for {step name: conclusion} of the report job (jobs API)
EVIDENCE_STEPS = ("Checkout", "Get every shard's evidence", "Gather it as qa-out/<shard>/")
RESET_STEP = "At most 2 start-state resets in the round"
# Critic round 3: the report steps that may fail and still name their cause in the log (the part check's own lines;
# an upload after the checks); the reset step only with its own count line (RESETS_RED). Any other failed step = None.
MAY_FAIL_STEPS = ("Every shard green, every part run", "Upload the labels", "Upload all the evidence in one download")
RESETS_RED = re.compile(r"\d+ start-state resets in this round \(more than 2\)")
RESET_LINE = re.compile(r"\[qa\] START-STATE RESET \d+:")
CHECK_LINE = re.compile(r"SHARD CHECK FAILED: (.*?)\s*$", re.M)
NEVER_RAN = re.compile(r"^parts never run: (.+)$")
SHARD_BAD = re.compile(r"^shard (\S+) ")
NO_DONE = re.compile(r"^shard (\S+) has no shard-done\.txt")
CHECK_OK = "shard check: every shard finished green and ran every part"


def round_pieces(jobs, matrix):
    """PURE. (why the round says nothing, or None; {shard: (conclusion, ran again)}) from a finished whole round's
    latest jobs. Only a plan or build job that did not pass (or no readable plan) says nothing (critic 4). A piece
    with no job, or that ended another way, is "unknown": all its parts run again. 'ran again' = its latest job is a
    later attempt: its first try was red (plan review A8: red then green is never plain green)."""
    if not matrix:
        return "its plan job's log does not show the round's pieces", {}
    by = {j.get("name"): j for j in jobs}
    for name in ("plan", "build"):
        if (by.get(name) or {}).get("conclusion") != "success":
            return f"job {name} did not pass", {}
    out = {}
    for e in matrix:
        job = by.get(f"device-qa ({e.get('shard')})") or {}
        c = job.get("conclusion")
        out[e.get("shard")] = (c if c in ("success", "failure", "cancelled", "timed_out") else "unknown",
                               int(job.get("run_attempt") or 1) > 1)
    return None, out


def piece_red_parts(listed, concl, again, log):
    """PURE. The parts of one piece to run again. None when it passed on its first try. Else EVERY part of it, except
    a part with its own green end line and no red one, in a piece that failed by itself on its first try with a
    readable log. A runner check with no FAILED word still makes its u-part red, so a green end line is a real pass
    (critic 5, 6: the qa-labels rows cannot say this)."""
    held = {p.lower() for p in listed}
    if concl == "success" and not again:
        return set()
    if concl != "failure" or again or log is None:
        return held
    # A1 (critic round 2): the runner finished and nothing outside its u-parts failed (a crash scan finding, the
    # profile, a fixture), else no green end line is proof: every part runs again.
    if OUTSIDE_LINE.findall(log) != ["0"] or NOT_FOUND.search(log):
        return held
    green = {(m.group(1) or m.group(2)).lower() for m in UPART_GREEN.finditer(log)}
    red = {(m.group(1) or m.group(2)).lower() for m in UPART_RED.finditer(log)}
    # D3 (self-review 17, 17 Dec 2026): a piece that failed while every part shows its own green end failed outside
    # its parts (more than 2 start-state resets on its phone: the runner sets status=1): every part runs again.
    return (held - (green - red)) or held


def report_red_parts(log, pieces, matrix, logs):
    """PURE. D5: the parts a round's failed report job names, or None when only a whole round can tell: no log; a
    report step before the part check did not pass, or no piece's evidence arrived (B2: the check then names every
    part, which is no cause); no line of the part check itself (A2: the log also prints the step's script, so "A shard
    failed" proves nothing); a failed report step the log does not explain (critic round 3); a cause this check does
    not know. A piece that did not pass is left to piece_red_parts.
    logs: {shard: log} of the pieces (round_reader reads them all when the round had resets), plus REPORT_STEPS."""
    if log is None:
        return None
    steps = logs.get(REPORT_STEPS)
    if steps is not None and any(steps.get(s) != "success" for s in EVIDENCE_STEPS):
        return None
    for s, c in (steps or {}).items():  # critic round 3: a failed step the log does not explain
        if c not in ("success", "skipped") and s not in MAY_FAIL_STEPS and not (
                s == RESET_STEP and RESETS_RED.search(log)):
            return None
    by = {e.get("shard"): e for e in matrix}
    lines = [m.group(1) for m in CHECK_LINE.finditer(log)]
    if CHECK_OK not in log and not lines:
        return None
    # B2: no shard's evidence arrived (the 0- pieces, canary and affected, are no shards of the check: critic round 3)
    held = {s for s, e in by.items() if piece_parts(e) - {"none"} and not str(s).startswith("0-")}
    if held and held <= {m.group(1) for m in map(NO_DONE.match, lines) if m}:
        return None
    need = set()
    for line in lines:
        never, bad = NEVER_RAN.match(line), SHARD_BAD.match(line)
        if never:
            need |= {p.lower() for p in never.group(1).split()}
        elif bad and bad.group(1) in by:
            if pieces.get(bad.group(1)) == ("success", False):
                need |= piece_parts(by[bad.group(1)])
        else:
            return None
    if RESETS_RED.search(log):
        for e in matrix:
            plog = logs.get(e.get("shard"))
            if plog is None or RESET_LINE.search(plog):
                need |= piece_parts(e)
    return {p.lower() for p in need} - {"none"}


def round_red_parts(run, pieces, matrix, logs):
    """PURE. The parts a finished round needs again, or None when only a whole round can tell. When its report job
    failed (round_reader keeps that job's log under REPORT_LOG), the parts that log names are added (D5, owner 17 Dec
    2026); a cause it does not know = None. A round that is not green with no red piece and no failed report job =
    None (critic 1). A red or unknown part of the A..R chain brings the whole chain (later chain parts ran on its broken
    state, critic 2)."""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import flows_to_check as ftc
    need, explained = set(), False
    for e in matrix:
        c, again = pieces.get(e.get("shard"), ("unknown", False))
        need |= piece_red_parts(sorted(piece_parts(e)), c, again, logs.get(e.get("shard")))
    if REPORT_LOG in logs:
        rep = report_red_parts(logs[REPORT_LOG], pieces, matrix, logs)
        if rep is None:
            return None
        need |= rep
        explained = True
    if not need and not explained and run.get("conclusion") != "success":
        return None
    if need & set(ftc.CHAIN):
        need |= set(ftc.CHAIN)
    return need


def newest_round(runs, sha, anc, read):
    """(base round or None, (pieces, matrix, logs) / None when plain green / the error text when it could not be
    read, the canary parts stopped rounds add, notes) for one phone lane. The base is the newest round (round_order)
    on an ancestor of `sha` that ended green, red or timed out and whose plan and build jobs passed. Every cancelled
    round newer than the base adds the canary parts (its red canary may have stopped it; critic 3). read(run) ->
    (jobs, matrix, {shard: log})."""
    import qa_shards
    notes, canary = [], set()
    for r in sorted(runs, key=round_order, reverse=True):
        c = r.get("conclusion")
        if r.get("status") != "completed" or c not in ("success", "cancelled") + RED_END:
            continue
        if not anc(r.get("head_sha"), sha):
            continue
        if c == "cancelled":
            canary |= set(qa_shards.CANARY.split())
            notes.append(f"round {r.get('id')} was cancelled: {qa_shards.CANARY} must pass again")
            continue
        if plain_green(r):
            return r, None, canary, notes
        try:
            jobs, matrix, logs = read(r)
        except Exception as e:  # noqa: BLE001 the newest round cannot be skipped unread: the gate blocks, naming it
            return r, f"{type(e).__name__}: {e}", canary, notes
        why, pieces = round_pieces(jobs, matrix)
        if why:
            notes.append(f"round {r.get('id')}: {why}")
            continue
        return r, (pieces, matrix, logs), canary, notes
    return None, None, canary, notes


_ROUNDS = {}


def round_reader(run):
    """(jobs, matrix, {shard: log}) of a finished whole round: the logs of its pieces that did not pass; when its
    report job failed, that job's log (key REPORT_LOG), its steps' conclusions (key REPORT_STEPS) and, when that log
    says the round had more than 2 start-state resets, the logs of its other pieces too (D5). An unreadable log raises:
    the gate names the round as unreadable and starts nothing ("re-check", critic 9). Read once per run attempt (B5:
    the release check's wait reads again every PHONE_POLL_SECONDS for hours; a finished attempt never changes, and
    "Re-run failed jobs" makes a new attempt, read afresh)."""
    key = (run.get("id"), int(run.get("run_attempt") or 1))
    if key not in _ROUNDS:
        _ROUNDS[key] = _read_round(run)
    return _ROUNDS[key]


def _read_round(run):
    jobs = run_jobs(run["id"])
    plan = next((j for j in jobs if j.get("name") == "plan"), None)
    matrix = matrix_from_plan_log(job_log(plan["id"])) if plan else None
    logs = {}
    for j in jobs:
        m = PIECE.match(j.get("name") or "")
        if m and (j.get("conclusion") != "success" or int(j.get("run_attempt") or 1) > 1):
            logs[m.group(1)] = job_log_or_none(j)
    rep = next((j for j in jobs if j.get("name") == REPORT_JOB), None)
    if run.get("conclusion") != "success" and rep and rep.get("conclusion") == "failure":
        logs[REPORT_LOG] = job_log(rep["id"])
        logs[REPORT_STEPS] = {s.get("name"): s.get("conclusion") for s in rep.get("steps") or []}
        if RESETS_RED.search(logs[REPORT_LOG]):
            for j in jobs:
                m = PIECE.match(j.get("name") or "")
                if m and m.group(1) not in logs:
                    logs[m.group(1)] = job_log_or_none(j)
    elif run.get("conclusion") != "success" and (rep or {}).get("conclusion") != "success":
        # Critic round 3: a report job that timed out, was cancelled or is missing ran no part check this gate can
        # trust: an empty log names no cause (report_red_parts), so only a whole round can tell.
        logs[REPORT_LOG] = ""
        logs[REPORT_STEPS] = {s.get("name"): s.get("conclusion") for s in (rep or {}).get("steps") or []}
    return jobs, matrix, logs


def ran_parts(named, log, uparts=()):
    """PURE. The parts a GREEN partial run proved: the parts its name lists, plus every A..R chain part the runner
    ran first for a named chain part that cannot start alone (run-device-qa.sh: only=r runs A ... R; the same lists as
    flows_to_check CHAIN / ALONE, checked equal by test_flow_tools.py), minus the parts it skipped ("[qa] PART BR
    SKIPPED (partial run)": a server function missing), minus a u-part (`uparts`, upart_names) with no green end
    line of its own in the log (A3, critic round 2: a deleted or moved call line runs nothing and the run stays
    green). An unreadable log (None), or a skipped name that is not one of those parts, proves nothing."""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import flows_to_check as ftc
    if log is None or NOT_FOUND.search(log):  # critic round 3: a command the runner could not find proves nothing
        return set()
    out = {p.lower() for p in named}
    for p in list(out):
        if p in ftc.CHAIN and p not in ftc.ALONE:
            out |= set(ftc.CHAIN[:ftc.CHAIN.index(p)])
    for m in SKIPPED_NAME.finditer(log):
        s = m.group(1).lower().replace("-", "")
        if s not in out:
            return set()
        out.discard(s)
    green = {(m.group(1) or m.group(2)).lower() for m in UPART_GREEN.finditer(log)}
    red = {(m.group(1) or m.group(2)).lower() for m in UPART_RED.finditer(log)}
    return {p for p in out if p not in uparts or (p in green and p not in red)}


def upart_names(text=None):
    """The parts the runner runs through upart() (lower case): the checkout's run-device-qa.sh unless `text`."""
    if text is None:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import flows_to_check as ftc
        text = (ftc.QA / "run-device-qa.sh").read_text(encoding="utf-8")
    return {n.lower() for n in UPART_CALL.findall(text)}


_PROVED = {}


def proved_parts(run):
    """(the parts a green partial run proved: ran_parts over its device-qa job logs; the parts that passed only on the
    runner's own second try: "FLAKY <U>:"), read once per run."""
    rid = run.get("id")
    if rid not in _PROVED:
        try:
            log = "".join(job_log(j["id"]) for j in run_jobs(rid) if (j.get("name") or "").startswith("device-qa"))
            ups = upart_names()
        except Exception as e:  # noqa: BLE001 an unreadable partial (or runner) proves nothing
            say(f"could not read partial run {rid} ({e}); it proves nothing")
            log, ups = None, ()
        _PROVED[rid] = (ran_parts(partial_parts(run.get("display_title")), log, ups),
                        {m.group(1).lower() for m in FLAKY_NAME.finditer(log or "")})
    return _PROVED[rid]


def pack_runs(parts, k=RERUN_RUNS):
    """PURE. The `only` lists that run these parts soonest, at most k side by side: every A..R chain part in ONE run
    (the runner runs the chain from part A up to the last one named), then every other part, longest first, onto the
    run that ends first. None when one run would take over RUN_MINUTES_MAX: a whole round is quicker then."""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import flows_to_check as ftc
    import qa_shards

    def minutes(p):
        return qa_shards.PART_MINUTES.get(p) or OLD_MINUTES.get(p) or UNKNOWN_MINUTES

    parts = sorted({p.lower() for p in parts}, key=_part_order)
    if not parts:
        return []
    runs = []  # [minutes, [parts]]
    chain = [p for p in parts if p in ftc.CHAIN]
    if chain:
        last = max(ftc.CHAIN.index(p) for p in chain)
        runs.append([CHAIN_MINUTES * (last + 1) / len(ftc.CHAIN), chain])
    for p in sorted((p for p in parts if p not in ftc.CHAIN), key=lambda p: (-minutes(p), _part_order(p))):
        if len(runs) < k:
            runs.append([minutes(p), [p]])
        else:
            low = min(runs, key=lambda r: r[0])
            low[0] += minutes(p)
            low[1].append(p)
    if max(r[0] for r in runs) > RUN_MINUTES_MAX:
        return None
    return [",".join(sorted(r[1], key=_part_order)) for r in runs]
def journeys_lane(sha):
    """R-1050, R-1069. The newest finished journeys run on an ancestor (round_order): green on its first try = the
    base. Red, green only after a re-run, or changes since it that reach the journeys = a green journeys run is needed
    on the release commit (or a paperwork-only commit just before it); a red one not fixed goes to NIGHT_BLOCK."""
    done = [r for r in lane_runs("journeys") if r.get("status") == "completed"
            and r.get("conclusion") in ("success",) + RED_END]
    base = next((r for r in sorted(done, key=round_order, reverse=True) if is_ancestor(r.get("head_sha"), sha)), None)
    if not base:
        return False, "journeys: no finished journeys run on main covers this commit"
    red = not plain_green(base)
    say(f"journeys: newest finished run {base['id']} on {base['head_sha'][:12]}: " + ("red" if red else "green"))
    sc = release_scope_of(base["head_sha"], sha)
    if not red and not sc["journeys"]:
        return True, base
    js = near(green_runs, sha, "journeys")
    if js:
        return True, js[0]
    if red:
        NIGHT_BLOCK.append(f"journeys: run {base['id']} on main is red; a green journeys run on {sha[:12]} fixes it")
    return False, "journeys: " + ("; ".join(sc["journeys"][:3]) or f"run {base['id']} is red") + ": run them on this commit"


def nightly_lane(sha, lane, fixme, cfg):
    """R-1050, R-1069. (True, run) when this lane covers the release commit, else (False, why). Red parts of the
    lane's newest finished round not passed again on the release commit go to NIGHT_BLOCK (they block every path).
    REPORT['partial'][lane] = the partial runs to start ("only1;only2", at most RERUN_RUNS), "" = a whole round."""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import flows_to_check as ftc
    import release_scope as rs
    if lane == "journeys":
        return journeys_lane(sha)
    base, info, canary, notes = newest_round(lane_runs(lane), sha, is_ancestor, round_reader)
    for n in notes[:6]:
        say(f"{lane}: passed over {n}")
    if not base:
        return False, f"{lane}: no finished whole round on main covers this commit"
    if isinstance(info, str):
        UNREAD.append(lane)
        NIGHT_BLOCK.append(f"{lane}: round {base['id']} ({base.get('html_url')}) on main could not be read ({info}); "
                           "run the release check again")
        return False, f"{lane}: round {base['id']} could not be read"
    pmap = ftc.part_map()
    red = set()
    if info:
        red = round_red_parts(base, *info)
    whole_round = red is None
    red = ((red or set()) | canary) - rs.RETIRED_PARTS
    known = set(ftc.expected_order())
    gone = sorted(p for p in red if known and p not in known)
    if gone:
        say(f"{lane}: red parts this commit no longer has (not needed): {', '.join(gone)}")
        red -= set(gone)
    say(f"{lane}: newest finished round {base['id']} on {base['head_sha'][:12]} ({base.get('html_url')}): "
        + ("red outside its pieces (its report job names no cause this check knows, or the pieces' evidence did not "
           "reach it): only a whole round can tell; "
           f"'Re-run failed jobs' on round {base['id']} re-runs only that job (about 5 minutes) and may clear it"
           if whole_round else
           "red parts " + ",".join(sorted(red, key=_part_order)) if red else "nothing red"))
    sc = release_scope_of(base["head_sha"], sha)
    rn = sc.get("runner")  # D15 (owner 17 Dec 2026): each check says how the test-runner edits since the base count
    say(f"{lane}: test-runner edits since {base['head_sha'][:12]}: " + (
        f"{rn['part_only']} in named parts ({', '.join(rn['parts']) or 'none'}), {rn['shared_n']} in shared lines, "
        f"{rn['comments']} comments only" + (f"; shared: {'; '.join(rn['shared'][:3])}" if rn["shared"] else "")
        if rn else "none"))
    partials = near(green_partials, sha, lane)
    for p in partials:
        p["proved"], p["flaky"] = proved_parts(p)
    strict = protected_parts(pmap, cfg)
    touched_fixme = [f for f in sc["flows"] if f in fixme]
    want = set(sc["parts"]) | red | {p for f in touched_fixme for p in pmap.get(f, set())}
    left = covered_by(want, partials, strict)
    runs = None if sc["whole"] or whole_round else pack_runs(left)
    REPORT["partial"][lane] = ";".join(runs or [])
    todo = ("green partial runs on " + sha[:12] + f" (profile {lane}), side by side: "
            + "; ".join(f"`only` = {x}" for x in runs) if runs else f"a green whole round on {sha[:12]} (profile {lane})")
    red_left = covered_by(red, partials, strict)
    if whole_round:
        NIGHT_BLOCK.append(f"{lane}: round {base['id']} on main is red outside its pieces (its report job names no "
                           f"cause this check knows, or the evidence did not reach it); {todo} fixes it ('Re-run failed "
                           f"jobs' on round {base['id']} re-runs only its failed jobs, its report job in about 5 "
                           "minutes, and may clear it)")
    elif red_left:
        why = (f"round {base['id']} on main is red in parts {','.join(red_left)}" if set(red_left) - canary else
               f"a newer round on main was cancelled, so its canary parts {','.join(red_left)} must pass again")
        NIGHT_BLOCK.append(f"{lane}: {why}; {todo} fix it")
    # G5 review: one retry then block is checked BEFORE anything can return (also when a whole run is needed).
    twice = protected_repeat(red_attempts(near(failed_partials, sha, lane), partials), cfg)
    if twice:
        NIGHT_BLOCK.append(f"{lane}: protected flow(s) red in two runs on {sha[:12]}: {', '.join(twice)}")
        return False, f"{lane}: protected flow(s) red twice on this commit: {', '.join(twice)}"
    if sc["whole"]:
        return False, f"{lane}: the changes since {base['head_sha'][:12]} need a whole run: " + "; ".join(sc["whole"][:4])
    if whole_round:
        return False, f"{lane}: round {base['id']} is red outside its pieces (its report job): a whole round is needed"
    if left:
        PARTIAL_NEEDED[lane] = (f"R-1069: run '{QA_WORKFLOW}' on {sha[:12]}: {todo} (the red parts of round "
                                f"{base['id']} and the parts the changes since {base['head_sha'][:12]} touch)")
        return False, f"{lane}: no green partial run on this commit ran {', '.join(left[:8])}"
    say(f"{lane}: the changes since {base['head_sha'][:12]} touch parts {', '.join(sorted(sc['parts'])) or 'none'}"
        f" (areas {', '.join(sc['areas']) or 'none'}; protected {', '.join(sc['protected']) or 'none'}); "
        + ("green partial runs on this commit ran them and the red parts" if want else "nothing to re-run"))
    return True, base


NIGHT_LANES = []  # the lanes that did not cover the release commit (the report names them: release_preflight starts
# their runs); a lane whose newest round could not be read is "re-check", which starts nothing (critic 9)
UNREAD = []


def nightly_path(sha):
    """R-1050. True when every nightly lane covers the release commit. Fills NIGHT_BLOCK / FIXME_BLOCK / NIGHT_LANES."""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import fix_me
    import release_scope as rs
    NIGHT_BLOCK.clear()
    FIXME_BLOCK.clear()
    NIGHT_LANES.clear()
    UNREAD.clear()
    data = fix_me.load()
    # R-1075: the Android release reads only the android part of the fix list (iPhone: ios_gate; panel: deploy_gate).
    for l in fix_me.report_lines(data, fix_me.today_ist(), "android"):
        say(l)
    FIXME_BLOCK.extend(fix_me.blockers(data, fix_me.today_ist(), "android"))
    cfg = rs.load_areas()
    fixme = fix_me.listed(data, "android")
    ok = True
    for lane in NIGHTLY_LANES:
        good, what = nightly_lane(sha, lane, fixme, cfg)
        if not good:
            say(f"R-1050 path: {what}")
            NIGHT_LANES.append("re-check" if lane in UNREAD else lane)
            ok = False
    return ok and not NIGHT_BLOCK and not FIXME_BLOCK


def ios_fixme_blocks():
    """R-1075: the iPhone part of the fix list (kind iphone): its lines are printed and its blockers stop the
    TestFlight upload (an iPhone entry older than 7 days; a protected iPhone flow red then green twice in 7 days).
    The Android and panel parts never block TestFlight."""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import fix_me
    data = fix_me.load()
    today = fix_me.today_ist()
    for l in fix_me.report_lines(data, today, "iphone"):
        if not l.startswith("BLOCKS: "):  # each block is said once, as the error line below
            say("iPhone: " + l)
    out = fix_me.blockers(data, today, "iphone")
    for b in out:
        say("::error::iPhone: " + b)
    if out:
        say("iPhone: " + fix_me.FIX_STEPS)
    return out


def ios_gate(sha):
    """R-1050, R-1069, before TestFlight: the newest finished iPhone whole run (ios.yml) on an ancestor on main, red
    or green (was: green on its first try, and any red after it blocked: "fix it first"). Its red names, and every
    name the changes since it reach, need an iPhone trial green on its first try on the release commit (or a
    paperwork-only commit just before it); shared or native code needs a whole iPhone run there. Exit 0 = pass."""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import flows_to_check as ftc
    import nightly
    blocks = ios_fixme_blocks()  # R-1075: printed first; they block whatever the runs below say
    runs = []
    for page in range(1, LANE_PAGES + 1):
        got = api(f"/repos/{REPO}/actions/workflows/{nightly.IOS_WORKFLOW}/runs?branch=main&per_page=100&page={page}"
                  ).get("workflow_runs", [])
        runs += [r for r in got if nightly.lane_of(r) == "iphone"]
        if len(got) < 100:
            break
    base, red, notes = ios_round(runs, sha, is_ancestor, ios_reader)
    for n in notes[:6]:
        say(f"iPhone: passed over {n}")
    if not base:
        say(f"::error::iPhone: no finished iPhone whole run on main covers {sha[:12]}")
        return 1
    if isinstance(red, str):
        say(f"::error::iPhone: whole run {base['id']} on main could not be read ({red}); run the check again")
        return 1
    red = set(red) | {ftc.IOS_NEEDS[n] for n in red if n in ftc.IOS_NEEDS}
    say(f"iPhone: newest finished whole run {base['id']} on {base['head_sha'][:12]}: "
        + ("red names " + ", ".join(sorted(red)) if red else "nothing red"))
    # G5 review: no unchecked code to TestFlight. What changed after that run decides what must run again.
    heads = paperwork_heads(sha)
    sc = release_scope_of(base["head_sha"], sha)
    ok, why = ios_cover(sc, heads, runs, ios_trials(heads), red)
    say(("" if ok else "::error::") + why)
    return 0 if ok and not blocks else 1


IOS_GROUP_LINE = re.compile(r"^([a-z0-9-]+) ,([A-Za-z0-9,_-]*),\s*$")
STAMP = re.compile(r"^\d{4}-\d\d-\d\dT[\d:.]+Z ")


def ios_groups_from_log(text):
    """PURE. {group: [names]} as the build job's "Check groups (R-963)" step printed them ("gym ,ios-gate-qr,...,")."""
    out = {}
    for raw in (text or "").splitlines():
        m = IOS_GROUP_LINE.match(STAMP.sub("", raw.strip()))
        if m:
            out[m.group(1)] = [n for n in m.group(2).split(",") if n]
    return out


def ios_round_red(jobs, groups, logs):
    """PURE. (why the run says nothing, or None; the names to run again) for a finished iPhone whole run. It says
    nothing when its build job did not pass (the 15-minute set-up failures) or a group has no job or ended another
    way. A group that did not pass, or ran again, needs ALL its names (1 to 5 names; critic 11: a name can miss its
    verdict line when an earlier step it leans on failed)."""
    by = {j.get("name"): j for j in jobs}
    if (by.get("build") or {}).get("conclusion") != "success":
        return "its build job did not pass", set()
    if not groups:
        return "its build job's log does not show the check groups", set()
    need = set()
    for g, names in groups.items():
        job = by.get(f"checks ({g})") or {}
        c = job.get("conclusion")
        if c not in ("success", "failure", "cancelled", "timed_out"):
            return f"group {g} " + (f"ended '{c}'" if c else "has no job"), set()
        again = int(job.get("run_attempt") or 1) > 1
        if c == "success" and not again:
            continue
        need |= set(names)  # critic 11: a name can fail to run without a verdict line, so the whole group
    return None, need


def ios_round(runs, sha, anc, read):
    """(base run or None, red names / the error text when it could not be read, notes): the newest iPhone whole run
    (round_order) on an ancestor of `sha` that ended green, red or timed out and says something (ios_round_red).
    read(run) -> (jobs, groups, {group: log})."""
    notes = []
    for r in sorted(runs, key=round_order, reverse=True):
        if r.get("status") != "completed" or r.get("conclusion") not in ("success",) + RED_END:
            continue
        if not anc(r.get("head_sha"), sha):
            continue
        if plain_green(r):
            return r, set(), notes
        try:
            jobs, groups, logs = read(r)
        except Exception as e:  # noqa: BLE001 the newest run cannot be skipped unread: the gate blocks, naming it
            return r, f"{type(e).__name__}: {e}", notes
        why, red = ios_round_red(jobs, groups, logs)
        if why:
            notes.append(f"run {r.get('id')}: {why}")
            continue
        return r, red, notes
    return None, set(), notes


def ios_reader(run):
    """(jobs, groups, {group: log}) of a finished iPhone whole run: the logs of its groups that did not pass."""
    jobs = run_jobs(run["id"])
    build = next((j for j in jobs if j.get("name") == "build"), None)
    # Build find (17 Dec 2026, run 50024339001): a build job that did not pass may have no log at all (cancelled
    # early: HTTP 404). Such a run says nothing (ios_round_red), so its log is never read; reading it blocked the
    # check for good.
    ok = bool(build) and build.get("conclusion") == "success"
    groups = ios_groups_from_log(job_log(build["id"])) if ok else {}
    if not ok:
        return jobs, groups, {}
    logs = {}
    for j in jobs:
        m = re.match(r"^checks \((.+)\)$", j.get("name") or "")
        if m and j.get("conclusion") != "success":
            logs[m.group(1)] = job_log_or_none(j)
    return jobs, groups, logs


def failed_partials(sha, kind):
    data = api(f"/repos/{REPO}/actions/workflows/{QA_WORKFLOW}/runs?head_sha={sha}&status=failure&per_page=50")
    return [r for r in data.get("workflow_runs", []) if r.get("conclusion") == "failure" and r.get("head_sha") == sha
            and partial_kind(r.get("display_title")) == kind]


# R-1067: a trial the landing robot started ends with " [land <key>]"; the names never include it.
IOS_TRIAL_TITLE = re.compile(r"^iPhone trial only=(.+?)(?: \[land [0-9a-f]{12}\])?$")


def ios_trials(heads):
    """Finished iPhone trial runs (ios.yml with `only`) on these commits, any branch."""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import nightly
    out = []
    for h in heads:
        out += [r for r in api(f"/repos/{REPO}/actions/workflows/{nightly.IOS_WORKFLOW}/runs?head_sha={h}&per_page=50"
                               ).get("workflow_runs", []) if r.get("head_sha") == h]
    return out


def ios_cover(sc, heads, whole_runs, trials, red=()):
    """PURE. (ok, why) for the iPhone. Shared or native code, a file off the map, or an iPhone flow no trial name
    runs (sc['ios_whole']) needs an iPhone whole run green on its first attempt on the release commit or a
    paperwork-only commit just before it; otherwise every trial name the changes reach (sc['ios']) and every red name
    of the base run (`red`, R-1069) needs a trial run green on its first attempt there."""
    if sc.get("ios_whole"):
        w = [r for r in whole_runs if r.get("head_sha") in heads and plain_green(r)]
        if w:
            return True, f"iPhone: whole run {w[0]['id']} green on {w[0]['head_sha'][:12]} covers the changes"
        return False, ("iPhone: the changes need a whole iPhone run on this commit (" + "; ".join(sc["ios_whole"][:3])
                       + f"): run ios.yml on {heads[0][:12]} with `only` empty")
    ran = set()
    for r in trials:
        m = IOS_TRIAL_TITLE.match(r.get("display_title") or "")
        if m and r.get("status") == "completed" and plain_green(r):
            ran |= set(m.group(1).replace(",", " ").split())
    want = set(sc.get("ios") or []) | set(red)
    left = sorted(want - ran)
    if left:
        return False, (f"iPhone: no iPhone trial green on its first try on {heads[0][:12]} ran {', '.join(left)}: run "
                       f"ios.yml with `only` = {','.join(left)}")
    return True, ("iPhone: trial runs on this commit ran " + ", ".join(sorted(want)) if want
                  else "iPhone: the changes reach no iPhone flow")


# G5 review (9): the large-text removal (docs/qa/large-text-removed.json) dropped the only checks of two real app
# faults; on the owner phone (font 1.3) these parts now cover them. A fault on the recheck list with no cover here
# blocks, so adding one to the list forces naming its owner-phone flow.
OWNER_RECHECK = {
    "TF-032": ("iPhone join: the verify step opened mid-card with its title out of view",
               "uat-rel-r917-a-welcome-join.yaml", "u917"),
    "TF-083": ("iPhone full workout: rest bar and set ticks", "phase1-a.yaml", "a"),
}


def removal_commit():
    """The commit that added docs/qa/large-text-removed.json (git, full history in release-apk.yml), or None."""
    import subprocess
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    try:
        out = subprocess.run(["git", "log", "-1", "--format=%H", "--diff-filter=A", "--", REMOVED_RECORD], cwd=root,
                             capture_output=True, text=True, timeout=60)
    except (OSError, subprocess.SubprocessError):
        return None
    return out.stdout.strip() or None if out.returncode == 0 else None


def recheck_list(root=None):
    root = root or os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    try:
        with open(os.path.join(root, REMOVED_RECORD), encoding="utf-8") as f:
            return list(json.load(f).get("recheck_on_owner_phone_font_1_3") or [])
    except (OSError, ValueError):
        return []


def owner_recheck_why(tfs, pmap, owner_runs, removed_at, sha, anc):
    """PURE. None when the owner phone has re-proved every fault on the recheck list, else the plain reason."""
    if not tfs:
        return None
    unknown = [t for t in tfs if t not in OWNER_RECHECK]
    if unknown:
        return (f"{', '.join(unknown)} lost its large-text check and no owner-phone flow is named for it "
                f"(phone_gate.OWNER_RECHECK)")
    for t in tfs:
        _, flow, part = OWNER_RECHECK[t]
        if part not in (pmap.get(flow) or set()):
            return f"{t}: its owner-phone cover {flow} is no longer run by part {part}"
    names = "; ".join(f"{t} ({OWNER_RECHECK[t][0]}) by part {OWNER_RECHECK[t][2]}" for t in tfs)
    if not removed_at:
        return f"the large-text removal commit cannot be read, so the owner-phone recheck of {names} is unproven"
    for r in owner_runs:
        if (r.get("status") == "completed" and plain_green(r) and anc(removed_at, r.get("head_sha"))
                and anc(r.get("head_sha"), sha)):
            return None
    return (f"the large-text tests were removed in {removed_at[:12]}; {names} must first pass on the owner phone "
            f"(font 1.3): no owner-phone nightly whole run green on its first try since then covers this commit yet")


def owner_recheck(sha):
    """None, or why the release waits for the owner-phone recheck of the removed large-text faults."""
    tfs = recheck_list()
    if not tfs:
        return None
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import flows_to_check as ftc
    return owner_recheck_why(tfs, ftc.part_map(), lane_runs("owner"), removal_commit(), sha, is_ancestor)


def _part_order(p):
    """The whole run's own order of parts, for the `only` lists the gate prints."""
    try:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import flows_to_check as ftc
        order = ftc.expected_order()
    except Exception:  # noqa: BLE001 order is only cosmetic
        order = []
    return (order.index(p) if p in order else 999, p)


def main():
    event = os.environ.get("GITHUB_EVENT_NAME", "")
    ref_type = os.environ.get("GITHUB_REF_TYPE", "")
    ref_name = os.environ.get("GITHUB_REF_NAME", "")
    skip = os.environ.get("SKIP_PHONE_GATE", "").strip().lower() == "true"

    if skip:
        if event == "workflow_dispatch":
            say("::warning::Phone-test gate SKIPPED by the manual input skip_phone_gate=true. This build was not proven on the cloud phone.")
            summary(True, "**Skipped on request (manual run).** Nothing here was proven on the cloud phone.")
            return 0
        say(f"skip_phone_gate ignored: only manual runs may skip (this is a {event} run)")

    sha = os.environ.get("GITHUB_SHA", "")
    if ref_type == "tag":
        sha = tag_commit(ref_name, sha)
    say(f"commit under release: {sha[:12]} ({ref_type} {ref_name})")

    if "--ios" in sys.argv[1:]:
        return ios_gate(sha)
    rc = gate(sha)
    write_report(sha)
    return rc


def gate(sha):
    if not (ci_runs(sha) or ci_ancestor(sha)):
        ci_dispatch(sha)  # R-898: start the build check now, so it runs while the phone runs are waited for
    # R-1050, R-1069: the newest-round path first; a red round not fixed and the fix-me list's blockers stop every
    # path.
    PARTIAL_NEEDED.clear()
    REPORT["partial"] = {}
    why = owner_recheck(sha)
    if why:
        msg = "R-1050: " + why
        print("::error::" + msg, flush=True)
        lines.append(msg)
        REPORT["missing"] = ["owner recheck"]
        summary(False, "**Blocked.** " + msg)
        return 1
    passed = nightly_path(sha)
    deadline = time.time() + PHONE_WAIT_SECONDS
    while (not passed and NIGHT_BLOCK and not FIXME_BLOCK and time.time() < deadline
           and any(running_runs(sha, lane) for lane in NIGHT_LANES if lane in NIGHTLY_LANES)):
        say(f"R-1069: partial runs are still going on {sha[:12]}; looking again in {PHONE_POLL_SECONDS} s")
        time.sleep(PHONE_POLL_SECONDS)
        PARTIAL_NEEDED.clear()
        REPORT["partial"] = {}
        passed = nightly_path(sha)
    if passed:
        if not ci_ok(sha):
            summary(False, "**Blocked.** The newest-round path passed, but the build check did not pass on this commit.")
            return 1
        summary(True, "Phone test **passed** (R-1069): the newest finished whole rounds (default phone, owner "
                      "phone) and journeys run on an ancestor count, and green partial runs on this commit ran their "
                      "red parts and every part the changes after them touch. Build check passed too.")
        return 0
    if NIGHT_BLOCK or FIXME_BLOCK:
        msg = "R-1069: " + "; ".join(NIGHT_BLOCK + FIXME_BLOCK)
        print("::error::" + msg, flush=True)
        lines.append(msg)
        # R-1069: name the lanes, so release_preflight starts their runs ("fix-me list" starts nothing: it needs a fix).
        REPORT["missing"] = list(NIGHT_LANES) + (["fix-me list"] if FIXME_BLOCK else [])
        summary(False, "**Blocked.** " + msg)
        return 1
    nightly_partial = dict(REPORT["partial"])
    nightly_needed = dict(PARTIAL_NEEDED)
    deadline = time.time() + PHONE_WAIT_SECONDS
    while True:
        PARTIAL_NEEDED.clear()
        REPORT["partial"] = {}
        covered = {}
        for kind in REQUIRED:
            found = cover(sha, kind)
            if found:
                covered[kind] = found
        missing = [k for k in REQUIRED if k not in covered]
        pending = {k: running_runs(sha, k) for k in missing}
        pending = {k: v for k, v in pending.items() if v}
        if not missing or not pending or time.time() >= deadline:
            break
        say("R-898: waiting for " + "; ".join(f"{k}: run {v[0]['id']} ({v[0].get('status')})" for k, v in pending.items())
            + f" on {sha[:12]}; looking again in {PHONE_POLL_SECONDS} s")
        time.sleep(PHONE_POLL_SECONDS)
    REPORT["missing"] = missing
    if pending:
        lines.append("Still running on this commit when the wait ended: " + ", ".join(
            f"{k} run {v[0]['id']}" for k, v in pending.items()))
    if not missing:
        if not ci_ok(sha):
            summary(False, "**Blocked.** The phone test passed, but the build check (typecheck + unit tests) did not pass on this commit.")
            return 1
        summary(True, "Phone test **passed** (one whole run) and the cross-role journeys: " + "; ".join(
            f"{PHONE_WORDS[k]}: [run {r['id']}]({r['html_url']}) on `{c[:12]}`" for k, (c, r) in covered.items())
            + ". Build check passed too.")
        return 0

    if not REPORT["ci"]:  # R-898: the report says the build check's state too (no waiting here)
        runs = ci_runs(sha)
        REPORT["ci"] = ({"pass": "pass", "fail": "fail", "wait": "wait"}[ci_verdict(runs)] if runs else
                        "wait" if sha in _CI_STARTED else "pass" if ci_ancestor(sha) else "none")
    phones = [k for k in missing if k in PHONES]
    parts = []
    if phones:
        need = " and ".join(PHONE_WORDS[k] for k in phones)
        parts.append(f"Run the phone test on this commit first, a whole run on API 34 for {need}: Actions > "
                     f"'{QA_WORKFLOW}' > Run workflow on {sha[:12]} (or on the commit before a version-bump-only "
                     f"commit), `only` empty, `profile` = " + " / ".join(phones) + ".")
    if "journeys" in missing:
        parts.append(f"Run the cross-role journeys on this commit: Actions > '{JOURNEY_WORKFLOW}' > Run workflow "
                     f"on {sha[:12]} (or on the commit before a version-bump-only commit).")
    for k in phones:
        if k in PARTIAL_NEEDED:
            parts.append(f"Or, quicker: {PARTIAL_NEEDED[k]}.")
    for k, v in nightly_needed.items():
        if v != PARTIAL_NEEDED.get(k):
            parts.append(f"Or (R-1069, newest-round path): {v}.")
        REPORT["partial"].setdefault(k, nightly_partial.get(k, ""))
    msg = " ".join(parts) + " Then re-run this release."
    print("::error::" + msg, flush=True)
    lines.append(msg)
    summary(False, "**Blocked.** " + msg)
    return 1


def cover(sha, kind):
    """(commit, run) of a passing whole run of this kind that covers `sha`, or None: on `sha`
    itself, or on a recent first-parent ancestor with only paperwork after it."""
    runs = green_runs(sha, kind)
    if runs:
        r = runs[0]
        say(f"{kind}: phone test passed on this exact commit: run {r['id']} ({r['html_url']})")
        return sha, r
    say(f"{kind}: no passing phone test on this exact commit")
    cur = sha
    for step in range(1, MAX_WALK + 1):
        commit = api(f"/repos/{REPO}/commits/{cur}")
        parents = [p["sha"] for p in commit.get("parents", [])]
        if len(parents) != 1:
            say(f"{kind}: {cur[:12]} has {len(parents)} parents; the walk stops here")
            return None
        cur = parents[0]
        prun = green_runs(cur, kind)
        if not prun:
            say(f"{kind}: no passing phone test on {cur[:12]} ({step} back)")
            continue
        r = prun[0]
        say(f"{kind}: phone test passed on {cur[:12]} ({step} back): run {r['id']} ({r['html_url']}); checking the diff")
        paper = only_paperwork(cur, sha)
        if isinstance(paper, list):
            # R-375: only phone-test files changed besides paperwork. The whole run on `cur` still proves the
            # app; the fixed checks must pass on THIS commit in a partial run on the same phone.
            if kind == "journeys":
                hit = [f for f in paper if is_journey_flow(f)]
                if hit:
                    say(f"journeys: files the journeys use changed after {cur[:12]} ({', '.join(hit[:5])}); run them again")
                    return None
                say(f"journeys: only phone-test files the journeys never use changed after {cur[:12]}")
                return cur, r
            parts = green_partials(sha, kind)
            # 12 Nov 2026: the partial runs must have run EVERY flow the changed files reach (one part per
            # flow is enough), not just any part: 0.77.0's r336 broke while the partial ran u438 / u401.
            need = parts_needed(paper) if parts else None
            left = unproven(need, parts) if need else []
            if left:
                REPORT["partial"][kind] = ",".join(sorted({min(need[f]) for f in left}, key=_part_order))
                PARTIAL_NEEDED[kind] = (f"R-375: phone-test files changed after the whole run on {cur[:12]} ({', '.join(paper[:5])}), "
                                        f"and no passing partial run on {sha[:12]} ran {', '.join(left[:5])}: run "
                                        f"'{QA_WORKFLOW}' on {sha[:12]} with `only` = "
                                        + ",".join(sorted({min(need[f]) for f in left})) + f", `profile` = {kind}")
                say(f"{kind}: the partial runs on this commit did not run {len(left)} changed flow(s): {', '.join(left[:8])}")
                return None
            if parts:
                p = parts[0]
                say(f"{kind}: phone-test files changed after {cur[:12]} ({', '.join(paper[:5])}); the partial run "
                    f"{p['id']} ({p.get('display_title')}) passed on this commit, so the whole run on {cur[:12]} still counts")
                return cur, r
            need = parts_needed(paper)
            if need:
                REPORT["partial"][kind] = ",".join(sorted({min(ps) for ps in need.values() if ps}, key=_part_order))
            PARTIAL_NEEDED[kind] = (f"R-375: phone-test files changed after the whole run on {cur[:12]} ({', '.join(paper[:5])}): "
                                    f"run '{QA_WORKFLOW}' on {sha[:12]} with `only` = the parts those files belong to, "
                                    f"`profile` = {kind}")
            say(f"{kind}: no passing partial run on this commit for the changed phone-test files")
            return None
        if paper:
            say(f"{kind}: everything after {cur[:12]} changes only notes, unit tests, CI scripts or the version")
            return cur, r
        say(f"{kind}: the commits after it change the app itself, so that pass does not cover this release")
        return None
    return None

if __name__ == "__main__":
    sys.exit(main())
