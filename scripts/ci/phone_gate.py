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

Each phone passes when ONE of these is true:
  1. A qa-device.yml run of that kind with conclusion "success" exists for the tagged commit itself.
  2. One passed on a recent first-parent ANCESTOR (up to MAX_WALK commits back),
     AND the ancestor -> tag diff touches ONLY things that never change the installed app:
       - PROGRESS.md, CONTEXT.md, anything under docs/
       - unit tests (apps/mobile/test/**), the CI scripts (scripts/ci/**) and the journey tests
         (apps/dashboard/e2e-live/**: Playwright code that drives the admin app; never in the APK)
       - apps/mobile/app.json, where every changed line is the "version" line
     (e.g. a unit-test fix, then "bump the version, update PROGRESS", on top of the tested one).
     R-375 (owner, 6 Nov 2026, option A): phone-test files (apps/mobile/qa/**: Maestro flows and their
     scripts, never in the APK) may change too, when a PARTIAL run on API 34 on the same phone passed on
     the release commit itself (the fixed parts, rerun). The journeys accept such a change only when no
     file they use changed (xj-*, run-journeys*, the shared sub-* flows).
     T-13 (R-885, owner 4 Dec 2026: "I just don't want time wasted in incorrect test cases"): when no GREEN whole
     run covers the commit, a FAILED whole run on such an ancestor counts too, when it failed ONLY on flows the
     phone-test-only change after it fixed, and green partial runs on the release commit re-ran every red and
     cancelled piece of it (one partial per piece, all its parts, same phone, API 34, no env row, no part skipped).
     See t13_cover().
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
PAPERWORK_DIRS = ("docs/", "apps/mobile/test/", "scripts/ci/", "apps/dashboard/e2e-live/", "apps/hq/", "deploy/hq/")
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
    req = urllib.request.Request(API + path)
    req.add_header("Accept", "application/vnd.github+json")
    req.add_header("X-GitHub-Api-Version", "2022-11-28")
    if TOKEN:
        req.add_header("Authorization", "Bearer " + TOKEN)
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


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
    everything after it is build paperwork (docs/, PROGRESS.md, CONTEXT.md, the app.json version line); else None.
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
    """R-898: what the build check (ci.yml) never needs to see again: notes and cards only."""
    return name in PAPERWORK_FILES or name.startswith("docs/")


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


# ------------------------------------------------------------------ T-13 (R-885): finish a red round

PIECE = re.compile(r"^device-qa \((.+)\)$")
FAIL_FAST = "[qa] FAIL FAST"
FAILED_WORD = re.compile(r"\bFAILED\b")
RETRY_SUMMARY = re.compile(r"\bFAILED TWICE \(the first try is kept in try1/\)")
YAML_REF = re.compile(r"([A-Za-z0-9_.-]+\.yaml)")
SKIPPED_PART = re.compile(r"\[qa\] PART \S+ SKIPPED \(partial run\)")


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


def t13_pieces(jobs, matrix):
    """PURE. (reason it cannot count or None, {shard: conclusion} of the pieces that did not pass) for the latest
    attempt's jobs of a failed whole run. Strict: plan and build passed, every piece of the run's own matrix has a
    job, each passed, failed or was cancelled (fail-fast), and at least one failed."""
    if not matrix:
        return "its plan job's log does not show the run's pieces", {}
    by = {j.get("name"): j for j in jobs}
    for name in ("plan", "build"):
        if (by.get(name) or {}).get("conclusion") != "success":
            return f"job {name} did not pass", {}
    red = {}
    for e in matrix:
        shard = e.get("shard")
        job = by.get(f"device-qa ({shard})")
        if not job:
            return f"piece {shard} has no job", {}
        c = job.get("conclusion")
        if c not in ("success", "failure", "cancelled"):
            return f"piece {shard} ended '{c}'", {}
        if c != "success":
            red[shard] = c
    if "failure" not in red.values():
        return "no piece failed", {}
    return None, red


def removed_flows(paper, exists):
    """PURE (13 Dec 2026, owner: no large-text tests). Phone-test flows the change deleted: a deleted flow never
    runs again, so its old failure is explained by the change (the parts it was in still re-run green)."""
    return {p.rsplit("/", 1)[-1] for p in paper
            if p.startswith(QA_DIR) and p.endswith(".yaml") and not exists(p)}


def t13_failures(red, logs, reached):
    """PURE. Problems (empty = none) with the failures of the red pieces: every FAILED line, in failed AND
    cancelled pieces, must name a flow the phone-test change reaches (the changed flow itself, or one that runs it
    as a sub-flow), and a failed piece must have at least one such line (else it is a runner fault)."""
    out = []
    for shard, concl in sorted(red.items()):
        if shard not in logs:
            out.append(f"the log of piece {shard} could not be read")
            continue
        fl = failed_lines(logs[shard])
        if concl == "failure" and not fl:
            out.append(f"piece {shard} failed without a FAILED line (an emulator or runner fault)")
        for line in fl:
            m = YAML_REF.search(line)
            if not m:
                out.append(f"piece {shard}: '{line[:90]}' names no flow")
            elif m.group(1) not in reached:
                out.append(f"piece {shard}: {m.group(1)} failed but the phone-test change did not touch it")
    return out


def t13_ok_partial(run):
    """PURE. A partial run that may stand in for a piece: same API 34 phone as named, no env row, no skipped part."""
    t = run.get("display_title") or ""
    return ", env " not in t and not run.get("skipped")


FAILED_PART = re.compile(r"\[qa\] PART ([A-Za-z0-9_-]+) FAILED TWICE")


def t13_rerun_parts(entry, log):
    """PURE. The parts of one red piece a partial run must re-run (owner, 13 Dec 2026: "I do not want to run the
    whole test ... change this"): the first part that failed twice and every part after it in the piece's own order
    (fail-fast skipped those). Parts before it passed in the whole run. No readable failed part = the whole piece."""
    order = []
    for key in ("parts", "only", "extra"):
        for x in str(entry.get(key) or "").replace(",", " ").split():
            if x != "none" and x not in order:
                order.append(x)
    failed = {m.group(1).lower() for m in FAILED_PART.finditer(log or "")}
    for i, part in enumerate(order):
        if part.lower() in failed:
            return set(order[i:])
    return set(order)


def t13_left(need, partials):
    """PURE. The pieces ({shard: parts}) that no ONE usable green partial run fully re-ran, sorted. One run per
    piece, so its parts run in their own order on one emulator, as in the whole run."""
    sets = [partial_parts(r.get("display_title")) for r in partials if t13_ok_partial(r)]
    return sorted(shard for shard, parts in need.items() if not any(parts <= s for s in sets))


def failed_whole_runs(sha, kind):
    """Whole qa-device.yml runs of this phone on `sha` that FAILED, newest first."""
    data = api(f"/repos/{REPO}/actions/workflows/{QA_WORKFLOW}/runs?head_sha={sha}&status=failure&per_page=50")
    return [r for r in data.get("workflow_runs", []) if r.get("conclusion") == "failure" and r.get("head_sha") == sha
            and not journey_run(r.get("display_title")) and run_kind(r.get("display_title")) == kind]


def run_jobs(run_id):
    return api(f"/repos/{REPO}/actions/runs/{run_id}/jobs?filter=latest&per_page=100").get("jobs", [])


def t13_cover(cur, sha, kind, run):
    """T-13 (R-885). (cur, run) when the FAILED whole run `run` on ancestor `cur` is finished by partial runs on
    `sha`, else None (and PARTIAL_NEEDED says which runs to start, when only those are missing)."""
    rid = run.get("id")
    say(f"{kind}: whole run {rid} on {cur[:12]} failed; T-13: checking whether a phone-test fix explains it")
    paper = only_paperwork(cur, sha)
    if not isinstance(paper, list):
        say(f"{kind}: T-13 does not apply: " + ("nothing in the phone test changed after it" if paper
                                                 else "more than notes and phone-test files changed after it"))
        return None
    try:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import flows_to_check as ftc
        reached = set(ftc.flows_reached(list(paper))) | removed_flows(paper, os.path.exists)
        jobs = run_jobs(rid)
        plan = next((j for j in jobs if j.get("name") == "plan"), None)
        matrix = matrix_from_plan_log(job_log(plan["id"])) if plan else None
        bad, red = t13_pieces(jobs, matrix)
        if bad:
            say(f"{kind}: T-13 does not apply to run {rid}: {bad}")
            return None
        logs = {}
        for j in jobs:
            m = PIECE.match(j.get("name") or "")
            if m and m.group(1) in red:
                logs[m.group(1)] = job_log(j["id"])
    except Exception as e:  # noqa: BLE001 strict: anything unreadable means the old rule (a whole run) applies
        say(f"{kind}: T-13 could not read run {rid} ({e}); a whole run is needed")
        return None
    problems = t13_failures(red, logs, reached)
    if problems:
        say(f"{kind}: T-13 does not apply to run {rid}: " + "; ".join(problems[:5]))
        return None
    pieces = {e["shard"]: (t13_rerun_parts(e, logs.get(e["shard"])) if red.get(e["shard"]) == "failure"
                           else piece_parts(e)) for e in matrix if e.get("shard") in red}
    partials = green_partials(sha, kind)
    for p in partials:
        try:
            text = "".join(job_log(j["id"]) for j in run_jobs(p["id"]) if (j.get("name") or "").startswith("device-qa"))
        except Exception as e:  # noqa: BLE001 an unreadable partial proves nothing
            say(f"{kind}: could not read partial run {p.get('id')} ({e}); it does not count")
            text = None
        p["skipped"] = text is None or bool(SKIPPED_PART.search(text))
    usable = [p for p in partials if t13_ok_partial(p)]
    left = t13_left(pieces, partials)
    need = parts_needed(paper)
    flows_left = unproven(need, usable) if need else []
    if need is None:
        say(f"{kind}: T-13 needs the map of changed flows to parts, which could not be read")
        return None
    if left or flows_left:
        runs = [",".join(sorted(pieces[s], key=_part_order)) for s in left]
        runs += sorted({min(need[f]) for f in flows_left})
        PARTIAL_NEEDED[kind] = (f"T-13: the whole run {rid} on {cur[:12]} failed only on flows the phone-test fix changed "
                                f"({', '.join(sorted(reached)[:5])}); finish it with green partial runs of '{QA_WORKFLOW}' on "
                                f"{sha[:12]}, `profile` = {kind}, api 34, one run per line (they may run side by side): "
                                + "; ".join(f"`only` = {r}" for r in runs))
        say(f"{kind}: T-13: still to re-run on this commit: pieces {', '.join(left) or 'none'}; changed flows "
            f"{', '.join(flows_left) or 'none'}")
        return None
    say(f"{kind}: T-13: whole run {rid} on {cur[:12]} failed only on flows the phone-test fix changed, and green "
        f"partial runs on this commit re-ran its red and cancelled pieces ({', '.join(sorted(red))}) and the changed "
        f"flows: it counts")
    return cur, run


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

    rc = gate(sha)
    write_report(sha)
    return rc


def gate(sha):
    if not (ci_runs(sha) or ci_ancestor(sha)):
        ci_dispatch(sha)  # R-898: start the build check now, so it runs while the phone runs are waited for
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
            if kind in PHONES:
                red = failed_whole_runs(cur, kind)
                if red:
                    found = t13_cover(cur, sha, kind, red[0])
                    if found:
                        return found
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
