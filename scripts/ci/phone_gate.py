#!/usr/bin/env python3
"""Release gate: a release may only be built from a commit whose must-pass checks are proven on the cloud phones.

Called by .github/workflows/release-apk.yml before anything is published; `--ios` before a TestFlight upload.
R-1099 (openspec/changes/faster-release-check; owner, 23 Dec 2026). The verdict is per PART, on both phones:
  - blocks: a red or unproven name of must_pass.json, the same for the parts of an item picked for this release
    (card_ready.release_items), a red journeys run, a crash find, a serious app bug, an open bug of a release item, a
    touched part that has not finished, the build check (ci.yml) and its database job;
  - every other red never blocks by itself: it goes on the owner's list (not_working.py), and a tag needs his line
    "Go with known problems <version> [<code of the list>]: ..." when that list is not empty.
Each phone starts from its NEWEST finished whole round on an ancestor, green or red: a round on main, or the round of a
landing (R-1293: the same parts, on the commit that landed). Its unproven parts, and the parts the changes since it touch, run again in partial runs on the release commit (or on a commit with only paperwork after
it). The iPhone check does the same for each name of ios.yml, from its newest result (judge_ios).
A red must-pass or item part needs a cause row in docs/qa/test-faults.jsonl (read from origin/main), also when it
then passed. Manual runs may skip the gate (skip_phone_gate=true); a tag never can.
The gate waits for a build check or a phone run that is going on (R-898), and PHONE_GATE_REPORT=<file> gets what is
still missing, as JSON, for release_preflight.py --dispatch.

Env: GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_SHA, GITHUB_REF, GITHUB_REF_TYPE, GITHUB_REF_NAME,
     GITHUB_EVENT_NAME, TAG_MESSAGE (release.py: the message of the tag it is about to make), SKIP_PHONE_GATE ("true" to skip; honoured only for workflow_dispatch),
     QA_WORKFLOW (default qa-device.yml), GITHUB_STEP_SUMMARY (optional).
Exit 0 = pass, 1 = blocked.
"""
import base64
import datetime
import http.client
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
CONDITIONS, CONDITIONS_WORKFLOW = "conditions", "qa-conditions.yml"  # the phone conditions: no internet, a stalled line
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
APP_JSON = "apps/mobile/app.json"
TAG = {"message": "", "version": ""}  # the release tag's message (tag_commit), or the coming one's (TAG_MESSAGE)
NO_GO = "this version has known problems, and the tag message needs his go"
VERSION_LINE = re.compile(r'^\s*"version"\s*:\s*"[^"]*"\s*,?\s*$')

lines = []


def _here():
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))


def say(msg):
    print(msg, flush=True)
    lines.append(msg)


def request(path, body=None):
    req = urllib.request.Request(API + path, data=body)
    req.add_header("Accept", "application/vnd.github+json")
    req.add_header("X-GitHub-Api-Version", "2022-11-28")
    if TOKEN:
        req.add_header("Authorization", "Bearer " + TOKEN)
    return req


def tried(read):
    """read(), up to 3 times (never for a POST). A server or network fault waits a few seconds; a limit (403, 429) as
    long as the server says, at most a minute. Any other answer, like a 404, is final."""
    for n in (1, 2, 3):
        try:
            return read()
        except (OSError, http.client.HTTPException) as e:
            code, nap = getattr(e, "code", 500), 3 * n
            if n == 3 or code < 500 and code not in (403, 429):
                raise
            if code in (403, 429):
                said, reset = e.headers.get("Retry-After") or "", e.headers.get("x-ratelimit-reset") or ""
                nap = (int(said) if said.isdigit() else int(reset) - int(time.time())
                       if reset.isdigit() and e.headers.get("x-ratelimit-remaining") == "0" else 20)
        time.sleep(max(1, min(nap, 60)))


def api(path):
    def read():
        with urllib.request.urlopen(request(path), timeout=60) as r:
            return json.load(r)
    return tried(read)


def api_post(path, body):
    """POST (a workflow dispatch). Returns the HTTP status."""
    req = request(path, json.dumps(body).encode())
    req.add_header("Content-Type", "application/json")
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.status


_LISTS = None  # {path: its runs} while gate() waits; None = nothing is kept


def run_list(path):
    """The runs of one list page. While gate() waits, a page whose runs have all ended is not asked again."""
    if _LISTS is not None and path in _LISTS:
        return _LISTS[path]
    runs = api(path).get("workflow_runs", [])
    if _LISTS is not None and all(r.get("status") == "completed" for r in runs):
        _LISTS[path] = runs
    return runs


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):  # noqa: D401 the log lives on another host: no token there
        return None


def api_text(path):
    """A text answer (a job's log)."""
    return api_bytes(path).decode("utf-8", "replace")


def api_bytes(path):
    """A raw answer (a job's log, an artifact zip). GitHub answers with a redirect to a signed address; the token
    must NOT be sent there, so the redirect is followed by hand without it."""
    def read():
        try:
            with urllib.request.build_opener(_NoRedirect).open(request(path), timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code not in (301, 302, 303, 307, 308) or not e.headers.get("Location"):
                raise
            with urllib.request.urlopen(e.headers["Location"], timeout=120) as r:
                return r.read()
    return tried(read)


def job_log(job_id):
    """The whole log of one job of a run, as text."""
    return api_text(f"/repos/{REPO}/actions/jobs/{job_id}/logs")


def job_log_or_none(job):
    """The log of one job, or None when the job was cancelled or skipped and GitHub has no log for it (HTTP 404:
    a job cancelled before a runner took it never writes one). Build find, 17 Dec 2026 (iPhone runs 50024339001 and
    49818635680): reading such a job raised and blocked the check for good. A missing piece log already means every
    part of that piece runs again (read_piece, report_red_parts). Any other unreadable log still raises."""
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


def tag_version(ref_name, message):
    """PURE. The version under release: the tag's name, or (release.py, before the tag) the first one in its message."""
    return next((m[0] for m in (re.search(r"\d+\.\d+\.\d+", t) for t in (ref_name, message)) if m), ref_name)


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
        full = api(f"/repos/{REPO}/git/tags/{obj['sha']}")
        TAG["message"] = TAG["message"] or full.get("message") or ""
        obj = full["object"]
        hops += 1
    if obj["type"] != "commit":
        raise SystemExit(f"tag {tag} does not point at a commit (type {obj['type']})")
    return obj["sha"]


# The two phones a release must pass on (audit v2, 16 Oct 2026), in the order they are reported.
# The owner phone joined on 16 Oct 2026, once both whole runs were green on 77d5c5d: owner
# 38921849919 (+ Monkey), default 38921852434. The default stays too: two parallel free runs.
PHONES = ("default", "owner")
def workflow_of(kind):
    return JOURNEY_WORKFLOW if kind == "journeys" else CONDITIONS_WORKFLOW if kind == CONDITIONS else "ios.yml" if kind == "iphone" else QA_WORKFLOW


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


# These parts refuse to run on the live gym server, so that a test never touches a live offer or a live feed (their first
# step is life_server.py, offer_server.py, fee_server.py or feed_server.py "ready" in apps/mobile/qa).
# A run with the phone's own small server is their only proof (R-1405, 30 Dec 2026). No other part may join a run like that.
# R-1293 (2 Jan 2027): u1422real and ufeedreal were not named, so nothing could ever prove them. ufeedreal comes with the
# Gym feed (R-1402). test_phone_gate.py reads the runner: a new part like these cannot be forgotten again.
OWN_SERVER_ONLY = frozenset({"u1405real", "u1422real", "u1438real", "ufeedreal"})
OWN_SERVER_RUN = ", own server on Android 34,"


def own_server_proof(title):
    """PURE. A partial run on the phone's own small server (own_server.py) that ran only parts of OWN_SERVER_ONLY."""
    parts = partial_parts(title) - {"noaffected"}
    return OWN_SERVER_RUN in (title or "") and bool(parts) and parts <= OWN_SERVER_ONLY


def partial_kind(title):
    """PURE. Which phone a PARTIAL qa-device.yml run on API 34 proved ("Device QA (partial u344 u15, api 34,
    profile owner)"), or None. It proves the parts whose own end line is green. A run on the phone's own small server
    proves only the parts that can run nowhere else (own_server_proof)."""
    t = title or ""
    if "(partial" not in t or "api 34" not in t and not own_server_proof(t) or journey_run(t):
        return None
    return "owner" if "profile owner" in t else "default" if "profile default" in t else None


def partial_parts(title):
    """PURE. The parts a partial qa-device.yml run ran, from its name ("Device QA (partial u401,u438, api 34,
    profile owner)" -> {"u401", "u438"}). Empty when the name says none."""
    m = re.search(r"\(partial (.*?), (?:api|own server on Android) \d+", title or "")
    return set(m.group(1).replace(",", " ").split()) if m else set()


def is_qa_flow_path(name):
    """The phone test's own files (Maestro flows, its scripts and sample data). Never built into the APK."""
    return name.startswith(QA_DIR)


def only_paperwork(base, head, build_check=False):
    """True when base...head changes only release paperwork. Strict: anything unclear is a no.
    R-375 (owner, 6 Nov 2026, option A): when the rest is paperwork and phone-test files (QA_DIR) changed
    too, the list of those files is returned instead of True; cover() then asks for a green partial run of
    the fixed parts on the release commit itself.
    R-898 build_check=True: the stricter list for the build check (is_build_paperwork_path; phone-test files,
    unit tests and CI scripts are NOT paperwork there, because ci.yml checks them). build_check="round": that list and
    the files of this check itself (is_round_paperwork_path), only for the question which rounds still count."""
    paperwork = (is_round_paperwork_path if build_check == "round" else
                 is_build_paperwork_path if build_check else is_paperwork_path)
    cmp = api(f"/repos/{REPO}/compare/{base}...{head}")
    if cmp.get("status") != "ahead" or not (1 <= (cmp.get("ahead_by") or 0) <= MAX_WALK):
        say(f"tested commit -> tag is not a short straight line (status {cmp.get('status')}, ahead_by {cmp.get('ahead_by')})")
        return False
    files = cmp.get("files") or []
    if not files and tree_of(base) == tree_of(head):
        say(f"{base[:12]} and {head[:12]} hold exactly the same files")
        return True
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
        if kind == CONDITIONS or kind == "journeys" and journey_run(t):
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


def run_jobs(run_id):
    return api(f"/repos/{REPO}/actions/runs/{run_id}/jobs?filter=latest&per_page=100").get("jobs", [])


def reran(job, run):
    """PURE. This job ran in a later attempt of its run. "Re-run failed jobs" copies every other job under the new
    attempt number: a copy started before the attempt did, and it keeps its own result."""
    return int(job.get("run_attempt") or 1) > 1 and (job.get("started_at") or "9") >= (run.get("run_started_at") or "")


def earlier_tries(run, jobs, rx):
    """[(job, log)] of the phone jobs (named as rx) that ran in an earlier attempt and are not among `jobs`, the
    newest attempt's: a red that a re-run turned green still counts."""
    seen, out = {(j.get("name"), j.get("started_at")) for j in jobs}, []
    for n in range(1, int(run.get("run_attempt") or 1)):
        for j in api(f"/repos/{REPO}/actions/runs/{run['id']}/attempts/{n}/jobs?per_page=100").get("jobs", []):
            key = (j.get("name"), j.get("started_at"))
            if key not in seen and rx.match(key[0] or "") and j.get("conclusion") != "skipped":
                seen.add(key)
                out.append((j, job_log_or_none(j)))
    return out


# ------------------------------------------------------------------ the runs a release starts from
NIGHTLY_LANES = ("default", "owner", "journeys")
RED_END = ("failure", "timed_out", "startup_failure")
LANE_PAGES = int(os.environ.get("LANE_PAGES", "5"))


def main_runs(kind):
    """Every run of this workflow on main, read page by page (plan review A3: not just the newest 100)."""
    out = []
    for page in range(1, LANE_PAGES + 1):
        rs = run_list(f"/repos/{REPO}/actions/workflows/{workflow_of(kind)}/runs?branch=main&per_page=100&page={page}")
        out += [r for r in rs if r.get("head_branch") == "main"]
        if len(rs) < 100:
            break
    return out


LAND_PAGES = int(os.environ.get("LAND_PAGES", "2"))  # 200 runs of a workflow on all branches: about 5 days


def landing_runs(kind):
    """The newest runs of this workflow on land/ branches (R-1293, 26 Dec 2026). A landing round tests the whole commit
    that then goes onto main, but on its own branch; before this, each release asked for one more whole round on main
    (about 2.5 hours) on the same code. The caller asks is_ancestor, so a round of a commit that never landed, or that
    was rebased, counts nowhere; release_scope names what changed after it, also what a join with main brought in."""
    out = []
    for page in range(1, LAND_PAGES + 1):
        rs = run_list(f"/repos/{REPO}/actions/workflows/{workflow_of(kind)}/runs?per_page=100&page={page}")
        out += [r for r in rs if (r.get("head_branch") or "").startswith("land/")]
        if len(rs) < 100:
            break
    return out


def lane_runs(lane):
    """Whole runs of this lane on main or of a landing, newest first."""
    _here()
    import nightly
    return sorted((r for r in main_runs(lane) + landing_runs(lane) if nightly.lane_of(r) == lane),
                  key=lambda r: r.get("created_at") or "", reverse=True)


_ANC = {}


def is_ancestor(a, b):
    """True when commit a is b or an ancestor of b (the compare API: b is 'ahead' of a or 'identical'). Only a 404 (a
    commit that is gone) is a no: any other error raises, so it never hides a run."""
    if a == b:
        return True
    if (a, b) not in _ANC:
        try:
            _ANC[(a, b)] = api(f"/repos/{REPO}/compare/{a}...{b}").get("status") in ("ahead", "identical")
        except urllib.error.HTTPError as e:
            if e.code != 404:
                raise
            _ANC[(a, b)] = False
    return _ANC[(a, b)]


def plain_green(run):
    """PURE. Green on its first attempt (plan review A8)."""
    return run.get("conclusion") == "success" and int(run.get("run_attempt") or 1) == 1


_HEADS = {}


# R-1293 (his yes, 26 Dec 2026 08:24): the full round that ran just before the app went into the main code counts, also
# when a change of this check itself landed on top of it. Only these files: no phone run and no build reads them.
CHECK_ITSELF = frozenset({"scripts/ci/phone_gate.py", "scripts/ci/card_ready.py", "scripts/ci/test_phone_gate.py",
                          "scripts/ci/test_release_items.py"})


def is_round_paperwork_path(name):
    """What a round never needs to see again: the build paperwork and the files of this check. ci.yml still tests them:
    ci_ancestor keeps the stricter list."""
    return is_build_paperwork_path(name) or name in CHECK_ITSELF


def paperwork_heads(sha):
    """[sha, then each first-parent ancestor with only notes, cards or the version line after it] (G5 review:
    release.py adds a card-fill commit and a version-only bump, and fix-me.yml commits its list to main, so a
    partial or journeys run on the commit just before them still proves the release). Same strict test as the
    build check (only_paperwork(build_check=True)), plus the files of this check (CHECK_ITSELF); the walk stops at the
    first commit that is not."""
    if sha not in _HEADS:
        out, cur = [sha], sha
        for _ in range(MAX_WALK):
            parents = [x["sha"] for x in api(f"/repos/{REPO}/commits/{cur}").get("parents", [])]
            if len(parents) != 1:
                break
            cur = parents[0]
            if only_paperwork(cur, sha, build_check="round") is not True:
                break
            out.append(cur)
        _HEADS[sha] = out
    return _HEADS[sha]


# Question 81 = A (his words, 29 Dec 2026 21:08): a round that ran on exactly the same files proves the release, also
# when the release commit was made again with other parents (30 Dec 2026: a second try of a tag cost whole rounds).
_TWINS, _TREES = {}, {}


def tree_of(sha):
    return api(f"/repos/{REPO}/commits/{sha}")["commit"]["tree"]["sha"]


def tree_entries(tree):
    """{name: (type, id)} of one folder. A list that GitHub cut short raises: it proves nothing."""
    if tree not in _TREES:
        got = api(f"/repos/{REPO}/git/trees/{tree}")
        if got.get("truncated"):
            raise ValueError(f"the file list of {tree[:12]} is cut short")
        _TREES[tree] = {e["path"]: (e["type"], e["sha"], e.get("mode")) for e in got["tree"]}
    return _TREES[tree]


def version_only(a, b):
    """The two app.json files differ in their version lines only."""
    def lines_of(blob):
        text = base64.b64decode(api(f"/repos/{REPO}/git/blobs/{blob}")["content"]).decode("utf-8")
        return [l for l in text.splitlines() if not VERSION_LINE.match(l)]
    return lines_of(a) == lines_of(b)


def same_files(a, b, folder=""):
    """True when two trees hold the same files, apart from what a round never needs to see again
    (is_round_paperwork_path, the version line). Walks only into folders that differ; stops at the first other file."""
    if a == b:
        return True
    x, y = tree_entries(a), tree_entries(b)
    for name in sorted(set(x) | set(y)):
        one, two, path = x.get(name), y.get(name), folder + name
        if one == two or is_round_paperwork_path(path) or is_round_paperwork_path(path + "/"):
            continue
        if one and two and one[0] == two[0] == "tree":
            if not same_files(one[1], two[1], path + "/"):
                return False
        elif not (path == APP_JSON and one and two and one[0] == two[0] == "blob" and one[2] == two[2]
                  and version_only(one[1], two[1])):
            return False
    return True


TWIN_LOOK = 15  # commits with other files that one look compares, folder by folder (a few API calls each)


def twin_runs(sha, kind, known):
    """The newest finished runs of this workflow on a commit outside `known` that holds the same files as `sha`, each
    one written as a run ON `sha`: the newest result wins, and a red counts as well as a green, as for any run there.
    The same tree id costs no call; other trees are compared only for main and the landings. A commit that cannot be
    read, or a GitHub that says no, is no proof: then the check asks for a run, as before."""
    key = (sha, workflow_of(kind))
    if key not in _TWINS:
        _TWINS[key], same, looked = [], {}, 0
        try:
            c = api(f"/repos/{REPO}/commits/{sha}")["commit"]
            runs = run_list(f"/repos/{REPO}/actions/workflows/{key[1]}/runs?status=completed&per_page=100")
            for r in runs:
                at, tree = r.get("head_sha"), (r.get("head_commit") or {}).get("tree_id")
                if not tree or at in known or not finished(r):
                    continue
                if tree not in same:
                    branch = r.get("head_branch") or ""
                    if tree != c["tree"]["sha"] and (looked >= TWIN_LOOK or branch != "main" and not branch.startswith("land/")):
                        continue
                    looked += tree != c["tree"]["sha"]
                    same[tree] = same_files(tree, c["tree"]["sha"])
                    if same[tree]:
                        say(f"{at[:12]} holds the same files as {sha[:12]}: its runs count for this release")
                if same[tree]:
                    _TWINS[key].append({**r, "head_sha": sha, "head_commit": {**r["head_commit"], "id": sha,
                                                                              "timestamp": c["committer"]["date"]}})
        except Exception as e:  # noqa: BLE001 an extra proof only
            say(f"the look for runs on the same files stopped ({type(e).__name__}: {str(e)[:80]})")
    return _TWINS[key]


_SCOPE = {}


def release_scope_of(base, sha):
    if (base, sha) not in _SCOPE:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import release_scope as rs
        _SCOPE[(base, sha)] = rs.scope(base, sha)
    return _SCOPE[(base, sha)]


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
UPART_RED = re.compile(r"\[qa\] (?:PART ([A-Za-z0-9_-]+) FAILED(?: TWICE\b.*)?[ \t\r]*$|NO RETRY ([A-Za-z0-9_-]+):)", re.M)
PART_LINE = re.compile(r"\[qa\] PART ([A-Za-z0-9_-]+) ([A-Z]+)")
SCAN_CLEAN = re.compile(r"\[qa\] SCAN CLEAN\b")
SCAN_FOUND = re.compile(r"\[qa\] SCAN FOUND (\w+): (.*)")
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
# read_piece). "A shard failed" only repeats the red pieces; "shard check: every shard finished green" says its
# own checks passed (a later upload failed). Any other cause, or resets with no part check in the log (older rounds:
# that step ran only when the reset step passed), = only a whole round can tell.
# A2 (critic round 2): the job log also prints each step's script, so "A shard failed (see its summary)" is in the
# log whenever that step started; only the part check's own output (CHECK_OK or a CHECK_LINE) says it ran. B2: when a
# report step before the check failed (the evidence did not arrive), or no piece's shard-done.txt arrived, the check's
# lines name every part: that is no cause, so only a whole round can tell.
REPORT_JOB = "report"
REPORT_LOG = "@report"  # round_reader's key for the report job's log (no piece is named with an "@")
TRIES = "@tries"  # round_reader's key for the earlier_tries() of its pieces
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


def round_pieces(jobs, matrix, run):
    """PURE. (why the round says nothing, or None; {shard: (conclusion, ran again)}) from a finished whole round's
    latest jobs. Only a plan or build job that did not pass (or no readable plan) says nothing (critic 4). A piece
    with no job, or that ended another way, is "unknown": all its parts run again. 'ran again' = reran():
    its first try was red (plan review A8: red then green is never plain green)."""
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
                               reran(job, run))
    return None, out


def report_red_parts(log, pieces, matrix, logs):
    """PURE. D5: the parts a round's failed report job names, or None when only a whole round can tell: no log; a
    report step before the part check did not pass, or no piece's evidence arrived (B2: the check then names every
    part, which is no cause); no line of the part check itself (A2: the log also prints the step's script, so "A shard
    failed" proves nothing); a failed report step the log does not explain (critic round 3); a cause this check does
    not know. A piece that did not pass is left to read_piece.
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


def newest_round(runs, sha, anc, read):
    """(base round or None, (pieces, matrix, logs) / None when plain green / the error text when it could not be
    read, [(round, (pieces, matrix, logs) or None)] of the cancelled rounds newer than the base, notes) for one phone
    lane. The base is the newest round (round_order) on an ancestor of `sha` that ended green, red or timed out and
    whose plan and build jobs passed. read(run) -> (jobs, matrix, {shard: log})."""
    import qa_shards
    notes, cut = [], []
    for r in sorted(runs, key=round_order, reverse=True):
        c = r.get("conclusion")
        if r.get("status") != "completed" or c not in ("success", "cancelled") + RED_END:
            continue
        try:
            if not anc(r.get("head_sha"), sha):
                continue
            jobs, matrix, logs = read(r)
        except Exception as e:  # noqa: BLE001 the newest round cannot be skipped unread: the gate blocks, naming it
            return r, f"{type(e).__name__}: {e}", cut, notes
        why, pieces = round_pieces(jobs, matrix, r)
        if c == "cancelled":  # its red canary may have stopped it (critic 3)
            cut.append((r, None if why else (pieces, matrix, logs)))
            notes.append(f"round {r.get('id')} was cancelled: its reds count, and {qa_shards.CANARY} must pass again")
        elif why:
            notes.append(f"round {r.get('id')}: {why}")
        else:
            return r, (pieces, matrix, logs), cut, notes
    return None, None, cut, notes


_ROUNDS = {}


def round_reader(run):
    """(jobs, matrix, {shard: log}) of a finished whole round: the log of every piece, green or red (R-1099: a green
    piece's own end, scan and retry lines count too); when its report job failed, that job's log (key REPORT_LOG) and
    its steps' conclusions (key REPORT_STEPS). An unreadable log raises: the gate names the round as unreadable and
    starts nothing ("re-check", critic 9). Read once per run attempt (B5: a finished attempt never changes, and
    "Re-run failed jobs" makes a new attempt, read afresh)."""
    key = (run.get("id"), int(run.get("run_attempt") or 1))
    if key not in _ROUNDS:
        _ROUNDS[key] = _read_round(run)
    return _ROUNDS[key]


def _read_round(run):
    jobs = run_jobs(run["id"])
    plan = next((j for j in jobs if j.get("name") == "plan"), None)
    matrix = matrix_from_plan_log(job_log_or_none(plan)) if plan else None
    logs = {}
    for j in jobs:
        m = PIECE.match(j.get("name") or "")
        if m:
            logs[m.group(1)] = job_log_or_none(j)
    if int(run.get("run_attempt") or 1) > 1:
        logs[TRIES] = earlier_tries(run, jobs, PIECE)
    rep = next((j for j in jobs if j.get("name") == REPORT_JOB), None)
    if run.get("conclusion") != "success" and rep and rep.get("conclusion") == "failure":
        logs[REPORT_LOG] = job_log(rep["id"])
        logs[REPORT_STEPS] = {s.get("name"): s.get("conclusion") for s in rep.get("steps") or []}
    elif run.get("conclusion") != "success" and (rep or {}).get("conclusion") != "success":
        # Critic round 3: a report job that timed out, was cancelled or is missing ran no part check this gate can
        # trust: an empty log names no cause (report_red_parts), so only a whole round can tell.
        logs[REPORT_LOG] = ""
        logs[REPORT_STEPS] = {s.get("name"): s.get("conclusion") for s in (rep or {}).get("steps") or []}
    return jobs, matrix, logs


def pack_runs(parts, k=RERUN_RUNS):
    """PURE. The `only` lists that run these parts soonest, at most k side by side: every A..R chain part in ONE run
    (the runner runs the chain from part A up to the last one named), then every other part, longest first, onto the
    run that ends first. None when one run would take over RUN_MINUTES_MAX: a whole round is quicker then."""
    _here()
    import flows_to_check as ftc
    import qa_shards

    def minutes(p):
        return qa_shards.PART_MINUTES.get(p) or OLD_MINUTES.get(p) or UNKNOWN_MINUTES

    parts = sorted({p.lower() for p in parts}, key=_part_order)
    own = [p for p in parts if p in OWN_SERVER_ONLY]  # one run each: qa_dispatch.py starts it with --own-server
    parts = [p for p in parts if p not in OWN_SERVER_ONLY]
    if not parts:
        return own
    k = max(1, k - len(own))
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
    return [",".join(sorted(r[1], key=_part_order)) for r in runs] + own


# ------------------------------------------------------------------ R-1099: one verdict per part


def must_pass(kind):
    """The names of must_pass.json that block a release (D1): kind "android", "iphone" or "scan" (find types)."""
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "must_pass.json"), encoding="utf-8") as f:
        return {n for h in json.load(f)["headings"].values() for n in h.get(kind) or []}


def part_state(p, log):
    """PURE. What one log says about part p: "green"; "flaky" (red, then green on the runner's own second try); "red";
    "finished" (it ran, with no end line and no FAILED line); "none" (it did not run, or was skipped)."""
    if p in {(m.group(1) or m.group(2)).lower() for m in UPART_RED.finditer(log)}:
        return "red"
    for m in UPART_GREEN.finditer(log):
        if (m.group(1) or m.group(2)).lower() == p:
            return "green" if m.group(1) else "flaky"
    words = [m.group(2) for m in PART_LINE.finditer(log) if m.group(1).lower() == p]
    if any(w.startswith("FAILED") for w in words):
        return "red"
    return "finished" if any(w != "SKIPPED" for w in words) else "none"


def reds_only(states):
    """PURE. The states of a piece or a run that proves nothing: its reds stay, its greens do not count."""
    return {p: "red" if s in ("red", "flaky") else "none" for p, s in states.items()}


def read_piece(parts, log, concl="success", again=False):
    """PURE. (why the piece proves nothing or None, {part: state}, [(find type, text)]) of one phone's log: a piece of
    a round, or a job of a partial run. It proves something only when the runner reached its end by itself on its first
    try: its scan wrote its line (D5), and nothing outside the parts and the scan failed. A part that was red in it
    stays red: it owes its cause."""
    outside = OUTSIDE_LINE.findall(log or "")
    finds = [(m.group(1), m.group(2).strip()) for m in SCAN_FOUND.finditer(log or "")]
    why = (f"it ended {concl}" if concl not in ("success", "failure") else
           "it ran again" if again else
           "it has no log" if log is None else
           "the runner could not find a command" if NOT_FOUND.search(log) else
           "its crash scan never ran" if not finds and not SCAN_CLEAN.search(log) else
           "the runner did not finish" if len(outside) != 1 else
           "something outside its parts failed" if outside != ["0"] and not finds else None)
    states = {p: part_state(p, log or "") for p in parts}
    if why:
        states = reds_only(states)
    if not why and concl == "failure" and not finds and set(states.values()) <= {"green", "flaky"}:
        why, states = "it failed with every part green", {p: "none" for p in parts}  # D3, 17 Dec 2026
    return why, states, finds


def names_part(row, p):
    """PURE. The row's words name part p. A name of 1 or 2 letters, and the word "link", must follow "part"."""
    text = f"{row.get('signature') or ''} {row.get('what') or ''}"
    before = r"\bparts? " if len(p) <= 2 or p == "link" else r"(?<![A-Za-z0-9-])"
    return bool(re.search(before + re.escape(p) + r"(?![A-Za-z0-9])", text, re.I))


def rows_of(rows, run_id):
    return [r for r in rows if str(run_id) in {str(x) for x in r.get("runs") or []}]


def cause_missing(rows, run_id, p=None):
    """PURE. None when a cause row that is not UNKNOWN names the run (and part p), else what to do (D3, D4)."""
    mine = [r for r in rows_of(rows, run_id) if p is None or names_part(r, p)]
    if any(r.get("verdict") != "UNKNOWN" for r in mine):
        return None
    what = f"run {run_id}" + (f" and part {p}" if p else "")
    return f"the cause of {what} is still UNKNOWN: find it" if mine else f"write a cause row that names {what}"


def week_start(today):
    return (datetime.date.fromisoformat(today) - datetime.timedelta(days=6)).isoformat()


def unknown_twice(rows, names, today):
    """PURE. The names with two or more UNKNOWN rows in the last 7 days (D3)."""
    new = [r for r in rows if r.get("verdict") == "UNKNOWN" and str(r.get("date") or "") >= week_start(today)]
    return sorted(p for p in names if sum(names_part(r, p) for r in new) >= 2)


def fixed_in(row, sha, tested=None):
    """The row's fix, or a copy of it, is in the release `sha` (for a find: and not yet in the commit that was tested)."""
    import card_ready
    return card_ready.fixed_in(row, sha, is_ancestor) and not (
        tested and card_ready.fixed_in(row, tested, is_ancestor))


def find_open(rows, rec, kind, sha):
    """None when a blocking find (D5) has its row and its fix, else what is missing. The row says "SCAN FOUND <type>":
    a row for a red part of the same run never clears a crash. An anr of the cloud phone has no fix: its CLOUD row is
    enough, and like every find it then needs a later green run of the piece's parts."""
    mine = [r for r in rows_of(rows, rec["run"]) if r.get("verdict") != "UNKNOWN" and
            f"scan found {kind}" in f"{r.get('signature') or ''} {r.get('what') or ''}".lower()]
    if any(kind == "anr" and r["verdict"] == "CLOUD" or fixed_in(r, sha, rec["sha"]) for r in mine):
        return None
    return ("its fix commit is not in this release, or was already in the tested commit" if mine else
            f"write a cause row that names the run and says 'SCAN FOUND {kind}', with its fix commit")


def fault_rows():
    """The fault log as it is on main NOW (D10): a row written after the tag counts. [] = it could not be read."""
    import subprocess
    _here()
    import test_faults
    got = subprocess.run(["git", "fetch", "--quiet", "origin", "+refs/heads/main:refs/remotes/origin/main"],
                         cwd=test_faults.ROOT, capture_output=True)
    return test_faults.log_rows("origin/main") if got.returncode == 0 else []


def finished(run):
    return run.get("status", "completed") == "completed" and run.get("conclusion") in ("success", "cancelled") + RED_END


def runs_on(heads, kind):
    """Every finished run of this workflow on these commits (heads[0] = the release), on any branch: whole rounds,
    partial runs, journeys; and the runs on other commits with the same files as the release (twin_runs)."""
    out = []
    for h in heads:
        path = f"/repos/{REPO}/actions/workflows/{workflow_of(kind)}/runs?head_sha={h}&per_page=100"
        runs = run_list(path) if h != heads[0] else api(path).get("workflow_runs", [])  # new runs start on the release
        out += [r for r in runs if r.get("head_sha") == h and finished(r)]
    return out + twin_runs(heads[0], kind, heads)


CUT = "its run was cancelled"  # its reds count, its greens prove nothing


def record(run, states, finds, why, again=False):
    if run.get("conclusion") == "cancelled":
        states, why = reds_only(states), CUT
    return {"run": run["id"], "url": run.get("html_url") or "", "sha": run.get("head_sha"), "why": why,
            "at": run.get("created_at") or "", "states": states, "finds": finds, "again": again}


_PARTIALS = {}


def partial_records(run):
    """What a finished partial run proved, one record for each of its phone jobs: each part by its own end line, also
    when another part made the run red (the chain parts the runner ran first have their own lines too)."""
    key = (run["id"], int(run.get("run_attempt") or 1))
    if key not in _PARTIALS:
        jobs = [j for j in run_jobs(run["id"]) if (j.get("name") or "").startswith("device-qa")]
        _PARTIALS[key] = earlier_tries(run, jobs, re.compile("device-qa")) + [(j, job_log_or_none(j)) for j in jobs]
    out = []
    for j, log in _PARTIALS[key]:
        ends = {(m.group(1) or m.group(2)).lower() for rx in (UPART_GREEN, UPART_RED) for m in rx.finditer(log or "")}
        why, states, finds = read_piece({p.lower() for p in partial_parts(run.get("display_title"))} | ends, log,
                                        j.get("conclusion"))
        if OWN_SERVER_RUN in (run.get("display_title") or ""):  # a part the runner ran first says nothing there
            states = {p: s if p in OWN_SERVER_ONLY else "none" for p, s in states.items()}
        out.append(record(run, states, finds, why, again=reran(j, run)))
    return out


def round_records(run, info):
    """(one record for each piece of a whole round, the parts its report job names; None = only a whole round can
    tell: the report job names no cause this check knows, or the round is red with no red piece)."""
    pieces, matrix, logs = info
    recs, held = [], {e.get("shard"): {p.lower() for p in piece_parts(e)} for e in matrix}
    for j, log in logs.get(TRIES, ()):
        why, states, finds = read_piece(held.get(PIECE.match(j["name"]).group(1), ()), log, j.get("conclusion"))
        recs.append(record(run, states, finds, why))
    for s, parts in held.items():
        c, again = pieces.get(s, ("unknown", False))
        why, states, finds = read_piece(parts, logs.get(s), c, again)
        recs.append(record(run, states, finds, why, again))
    if REPORT_LOG in logs:
        return recs, report_red_parts(logs[REPORT_LOG], pieces, matrix, logs)
    explained = any(r["why"] or r["finds"] or {"red", "finished", "none"} & set(r["states"].values()) for r in recs)
    return recs, set() if explained or run.get("conclusion") == "success" else None


def soft(lane, part, rec, platform="android"):
    return {"platform": platform, "phone": lane, "part": part, "run": rec["run"], "url": rec["url"]}


def judge_records(lane, recs, strict, rows, sha, platform="android"):
    """The reds of all records: (blocks that need a row or a fix, soft reds, {part: the time of the crash find it must
    pass after}). A network or other find makes the piece's strict parts red until a CLOUD row names the run (D5)."""
    fix, softs, crashed, blocking = [], [], {}, must_pass("scan")
    for r in recs:
        for kind in sorted({k for k, _ in r["finds"]} & blocking):
            text = next(t for k, t in r["finds"] if k == kind)
            why = find_open(rows, r, kind, sha)
            if why:
                fix.append(f"{lane}: run {r['run']} ({r['url']}) found {kind}: {text[:160]}; {why}")
            else:
                crashed.update({p: max(r["at"], crashed.get(p, r["at"])) for p in r["states"]})
                softs.append(soft(lane, kind, r, platform))  # said on his list, by its row
        other = [f"{k}: {t}" for k, t in r["finds"] if k not in blocking]
        if other and not any(x.get("verdict") == "CLOUD" for x in rows_of(rows, r["run"])):
            hit = strict & set(r["states"])
            r["states"].update({p: "red" for p in hit})
            say(f"{lane}: run {r['run']}: the scan found {other[0][:160]} (a CLOUD row that names the run clears it)")
            if not hit:
                softs.append(soft(lane, "scan", r, platform))
        for p, state in sorted(r["states"].items()):
            if p in strict and (state in ("red", "flaky") or r["again"] and state != "none"):
                why = cause_missing(rows, r["run"], p)
                if why:
                    fix.append(f"{lane}: {p} was red in run {r['run']}: {why}")
            elif p not in strict and state == "red":
                softs.append(soft(lane, p, r, platform))
    return fix, softs, crashed


WORST = ("red", "none", "finished", "flaky", "green")
GOOD = ("green", "flaky")


def part_open(p, recs, base_id, heads, strict, touched, again, crashed):
    """PURE. None when part p is proven for this release, else why not. A strict part must be green: its newest result
    on the release commit, else the round's when nothing touched it. Any other part must only have finished."""
    # A piece that proves nothing still shows its red for a strict part; a re-run piece leaves its first try standing.
    said = [(r, r["states"][p] if p in strict or not r["why"] else "none") for r in recs if p in r["states"]]
    old = min((s for r, s in said if r["run"] == base_id and not (r["again"] and r["why"] and s == "none")),
              key=WORST.index, default="none")
    there = [(r["run"], s) for r, s in said if r["sha"] in heads and s != "none"]
    if p in again:  # the round's report job, or a cancelled newer round, says that this part must run again
        old, there = "none", [x for x in there if x[0] != base_id]
    last = there[-1][1] if there else None
    if p in crashed:  # only a green that is newer than the crash counts
        when = [r["at"] for r, s in said if r["sha"] in heads and s != "none"]
        return None if last in GOOD and when[-1] > crashed[p] else "ran in the piece of a crash"
    if p in strict:
        if last in GOOD or not there and old in GOOD and p not in touched:
            return None
        return "is red" if "red" in (last, old) else "was touched" if old in GOOD else "is not proven"
    if there or old != "none" and p not in touched:
        return None
    return "was touched and has not finished" if old != "none" else "is not proven"


def judge(sha, lane, strict, rows):
    """The verdict of one phone (D2 to D6). strict = its must-pass and release-item parts. {"fix": blocks that need a
    row or a fix, "need": blocks that need runs, "runs": the `only` lists to start ([""] = a whole round), "soft": the
    reds that never block by themselves, "unread": the newest round, or its report job, must be read again first}."""
    _here()
    import flows_to_check as ftc
    import qa_shards
    import release_scope as rs
    v = {"fix": [], "need": [], "runs": [], "soft": [], "unread": False}
    strict = rs.in_round(strict, own=True)
    heads, whole, recs, again, touched = paperwork_heads(sha), [], [], set(), set()
    here = [r for r in runs_on(heads, lane) if ", env " not in (r.get("display_title") or "")]
    rounds = {r["id"]: r for r in lane_runs(lane) + [r for r in here if run_kind(r.get("display_title")) == lane]}
    base, info, cut, notes = newest_round(list(rounds.values()), sha, is_ancestor, round_reader)
    for n in notes[:6]:
        say(f"{lane}: passed over {n}")
    if isinstance(info, str):
        v["unread"] = True
        v["need"].append(f"{lane}: round {base['id']} ({base.get('html_url')}) on main could not be read ({info}); "
                         "run the release check again")
        return v
    if base:
        recs, named = round_records(base, info)
        sc = release_scope_of(base["head_sha"], sha)
        whole += sc["whole"]
        touched = rs.in_round({p.lower() for p in sc["parts"]})
        again = named or set()
        say(f"{lane}: newest finished round {base['id']} on {base['head_sha'][:12]} ({base.get('html_url')}); touched "
            f"since: {', '.join(sorted(touched, key=_part_order)) or 'none'}")
        rn = sc.get("runner")  # R-1069 D15 (owner, 17 Dec 2026): each check says how the test-runner edits count
        if rn:
            say(f"{lane}: test-runner edits since then: {rn['part_only']} in named parts, {rn['shared_n']} in shared "
                f"lines, {rn['comments']} comments only")
        for r in recs:
            if r["why"]:
                say(f"{lane}: the piece with {', '.join(sorted(r['states'])[:6])} proves nothing: {r['why']}")
        pieces, _, logs = info
        if (named is None and REPORT_LOG in logs and int(base.get("run_attempt") or 1) == 1
                and set(pieces.values()) == {("success", False)}):
            # Every phone piece keeps its own first result, so only the report job runs again. Red there twice = a round.
            v["unread"] = True
            v["need"].append(f"{lane}: only the report job of round {base['id']} is red: press 'Re-run failed jobs' on "
                             f"round {base['id']} ({base.get('html_url')}), then run the release check again")
        elif named is None:
            whole.append(f"round {base['id']} is red outside its pieces (its report job names no cause this check "
                         "knows, or the evidence did not reach it); start a new run, never 'Re-run failed jobs'")
    else:
        whole.append("no finished whole round on main or of a landing covers this commit")
    for r, info in cut:
        got = round_records(r, info)[0] if info else []
        if info and (r.get("head_branch") or "").startswith("land/") and not red_in(got) and not any(x["finds"] for x in got):
            say(f"{lane}: round {r['id']} was stopped by a newer push of its landing, and nothing was red in it")
            continue
        recs += got
        again |= set(qa_shards.CANARY.split()) | red_in(got) & strict

    def one(r):
        jobs, matrix, logs = round_reader(r)
        why, pieces = round_pieces(jobs, matrix, r)
        return None if why else round_records(r, (pieces, matrix, logs))[0]

    try:
        got = other_lines(rounds.values(), base, sha, one) if base else []
    except Exception as e:  # noqa: BLE001 as in newest_round: a round that cannot be read is never skipped
        v["unread"] = True
        v["need"].append(f"{lane}: an older round on another line could not be read ({type(e).__name__}: {e}); run the "
                         "release check again")
        return v
    recs += got
    again |= red_in(got) & strict
    gone = rs.RETIRED_PARTS | {"uat", "none"}
    known = set(ftc.expected_order())
    want = ({p for r in recs for p, s in r["states"].items() if s != "none" or r["why"] not in (CUT, LINE)} | touched | again | strict) & known - gone
    for r in here:
        if partial_kind(r.get("display_title")) == lane:
            recs += partial_records(r)
    recs.sort(key=lambda r: r["at"])
    v["fix"], v["soft"], crashed = judge_records(lane, recs, strict, rows, sha)
    ask = {}
    for p in sorted(want | set(crashed) & known, key=_part_order):
        why = part_open(p, recs, base and base["id"], heads, strict, touched, again, crashed)
        if why:
            ask.setdefault(why, []).append(p)
    packed = pack_runs([p for ps in ask.values() for p in ps])
    v["runs"] = [""] if whole or packed is None else packed
    if whole:
        v["need"].append(f"{lane}: a whole round on {sha[:12]} is needed: " + "; ".join(whole[:4]))
    elif ask:
        v["need"].append(f"{lane}: " + "; ".join(f"{', '.join(ps[:12])}{' ...' if len(ps) > 12 else ''} {why}"
                                                 for why, ps in ask.items())
                         + f"; start '{QA_WORKFLOW}' on {sha[:12]}, profile {lane}: "
                         + ("side by side " + "; ".join(f"`only` = {x}" for x in packed) if packed else
                            "a whole round (quicker than its parts one by one)"))
    else:
        say(f"{lane}: every must-pass and release-item part is proven, and every touched part has finished")
    return v


LINE = "a newer round that was made without this one is the base"


def other_lines(runs, base, sha, read):
    """The records of the older rounds that are in the release and not in the base (R-1293, review of 26 Dec 2026). A
    landing round can be newer than a red round on main and not hold it: that red may not get lost. Only the newest
    round of each line; its reds count (a cause row, and a strict part runs again), its greens prove nothing. The walk
    ends at the first round that the base holds. read(run) -> its records, or None when the run says nothing."""
    out, held = [], []
    for r in sorted(runs, key=round_order, reverse=True):
        at = r.get("head_sha")
        if r["id"] == base["id"] or round_order(r) > round_order(base) or not finished(r) or not is_ancestor(at, sha):
            continue
        if is_ancestor(at, base["head_sha"]):
            break
        got = None if any(is_ancestor(at, x) for x in held) else read(r)
        if got is None:
            continue
        if r["conclusion"] != "cancelled":
            held.append(at)
        for x in got:
            x["states"], x["why"] = reds_only(x["states"]), LINE
        out += got
    return out


def red_in(recs):
    return {p for x in recs for p, s in x["states"].items() if s == "red"}


_CUT_RED = {}


def cut_red(run):
    """A cancelled journeys run was already red: one of its jobs, or a step of it, had failed."""
    if run["id"] not in _CUT_RED:
        _CUT_RED[run["id"]] = any(x.get("conclusion") in RED_END for j in run_jobs(run["id"])
                                  for x in [j, *(j.get("steps") or [])])
    return _CUT_RED[run["id"]]


def judge_journeys(sha, rows, today):
    """The newest finished journeys run on an ancestor (on main, or on a paperwork head) is green, and on the release
    when the changes reach a journey. Each red of the last 7 days, also when a later run is green, has its cause row."""
    v = {"fix": [], "need": [], "runs": [], "soft": [], "unread": False}
    heads = paperwork_heads(sha)
    runs = {r["id"]: r for r in lane_runs("journeys") + [r for r in runs_on(heads, "journeys")
                                                         if journey_run(r.get("display_title"))]}
    done = [r for r in sorted(runs.values(), key=round_order, reverse=True)
            if finished(r) and is_ancestor(r.get("head_sha"), sha) and (
                r["conclusion"] != "cancelled" or (r.get("created_at") or "") >= week_start(today) and cut_red(r))]
    for i, r in enumerate(done):
        if not plain_green(r) and (i == 0 or (r.get("created_at") or "") >= week_start(today)):
            why = cause_missing(rows, r["id"])
            if why:
                v["fix"].append(f"journeys: run {r['id']} was red: {why}")
    if not done:
        v["need"].append(f"journeys: no finished journeys run covers this commit: run '{JOURNEY_WORKFLOW}'")
        return v
    base = done[0]
    say(f"journeys: newest finished run {base['id']} on {base['head_sha'][:12]}: {base['conclusion']}")
    reach = [] if base["head_sha"] in heads else release_scope_of(base["head_sha"], sha)["journeys"]
    if base["conclusion"] != "success":
        v["need"].append(f"journeys: run {base['id']} is red: a green '{JOURNEY_WORKFLOW}' run on {sha[:12]} is needed")
    elif reach:
        v["need"].append(f"journeys: {'; '.join(reach[:3])}: run '{JOURNEY_WORKFLOW}' on {sha[:12]}")
    return v


CONDITION_ROW = re.compile(r"\| (C\w+) \| [^|\n]* \| (PASS \(\d+ steps\)|PASS with|FAILED)")


def judge_conditions(sha, want, rows):
    """The phone conditions that hold new tests of the release's items (card_ready.conditions_in): each one's newest
    result on the release code is a plain PASS, read from the table that run-conditions.sh prints. A red one has its
    cause row. A run that ran again proves nothing; the conditions of no release item are only printed."""
    v = {"fix": [], "need": [], "runs": [], "soft": [], "unread": False}
    last = {}
    for r in sorted(runs_on(paperwork_heads(sha), CONDITIONS), key=lambda r: r.get("created_at") or ""):
        for j in run_jobs(r["id"]):
            if j.get("name") != CONDITIONS:
                continue
            for c, said in CONDITION_ROW.findall(job_log_or_none(j) or ""):
                red = said == "FAILED"
                say(f"conditions: {c} {'was red' if red else 'passed'} in run {r['id']}")
                if c in want:
                    last[c] = "red" if red else "green" if said[5:6] == "(" and int(r.get("run_attempt") or 1) == 1 else "none"
                    why = cause_missing(rows, r["id"], c) if red else None
                    if why:
                        v["fix"].append(f"conditions: {c} was red in run {r['id']}: {why}")
    bad = sorted(c for c in want if last.get(c) != "green")
    if bad:
        v["need"].append(f"conditions: {', '.join(bad)} not proven; start '{CONDITIONS_WORKFLOW}' on {sha[:12]}")
    return v


def bug_blocks(rows, items, sha):
    """Serious app bugs that this release does not fix (they block wherever the test is), and what stops an item
    picked for this release: an open bug that names it, or a card that cannot be read (D4, D16)."""
    out = [f"serious app bug {r['id']}: {r.get('member_sees') or r.get('signature')}; its fix is not in this release"
           for r in rows if r.get("verdict") == "APP_BUG" and r.get("serious") is True and not fixed_in(r, sha)]
    for i in items:
        if i["problem"]:
            out.append(f"release item {i['id']} ({i['title']}): {i['problem']}")
        out += [f"release item {i['id']} ({i['title']}) has the open bug {b}: fix it, or take the item out"
                for b in i["bugs"]]
    return out


def bugs_and_items(sha, today, key):
    """(rows or None, items, strict names, blocks) shared by the Android and the iPhone check; key = the item's field
    with its own names ("parts" or "ios")."""
    import card_ready
    rows = fault_rows()
    if not rows:
        return None, [], set(), ["the fault log could not be read from main, so an open bug could be lost: run the "
                                 "check again"]
    items = card_ready.release_items(sha)
    for i in items:
        say(f"release item {i['id']} ({i['title']}): {', '.join(sorted(i[key])) or 'no test of its own'}")
    strict = must_pass("android" if key == "parts" else "iphone") | {p.lower() for i in items for p in i[key]}
    return rows, items, strict, bug_blocks(rows, items, sha) + [
        f"{p} has two UNKNOWN rows in 7 days: find the cause" for p in unknown_twice(rows, strict, today)]


def owner_go(sha, softs, rows, today, on_tag):
    """None, or why the tag must wait: the list of what is not working (D13) is not empty and the tag message has no
    go from him. on_tag: a tag, or release.py about to make one; any other check only prints the list."""
    import not_working
    try:
        got = not_working.build(sha, softs, rows, today)
    except (Exception, SystemExit) as e:  # noqa: BLE001 a list that stops must stop the release, naming why
        return f"the list of what is not working could not be made: {e}"
    for l in str(got["text"]).splitlines():
        say(l)
    REPORT["not_working"] = got["text"] if got["items"] else ""
    why = got["items"] and on_tag and not_working.go_missing(sha, TAG["message"], TAG["version"], got["items"])
    return f"{NO_GO}: {why}" if why else None


def android_verdict(sha):
    """Both phones, the journeys and the bugs: ({lane: verdict}, blocks that need a row or a fix, rows, today)."""
    _here()
    import fix_me
    today = fix_me.today_ist()
    for l in fix_me.report_lines(fix_me.load(), today, "android"):  # report lines only: the list no longer blocks
        say(l)
    rows, items, strict, fix = bugs_and_items(sha, today, "parts")
    lanes = {} if rows is None else {
        lane: judge_journeys(sha, rows, today) if lane == "journeys" else judge(sha, lane, strict, rows)
        for lane in NIGHTLY_LANES}
    want = {c for i in items for c in i.get("conditions") or ()}
    if rows is not None and want:
        lanes[CONDITIONS] = judge_conditions(sha, want, rows)
    return lanes, fix + [b for v in lanes.values() for b in v["fix"]], rows, today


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


# R-1067: a trial the landing robot started ends with " [land <key>]"; the names never include it.
LAND_KEY = re.compile(r" \[land [0-9a-f]{12}\]$")
IOS_TRIAL_TITLE = re.compile(r"^iPhone trial only=(.+?)(?: \[land [0-9a-f]{12}\])?$")
# The lines of a group job (ios.yml). Its verdict step prints one line for each name after its own title. An "ok" line
# before that title is one flow FILE (run 50984956156: "ok      ios-rest-alert", and the name was red): it proves nothing.
IOS_VERDICT = "### Verdict (every flow), group "
IOS_OK = re.compile(r"^ok      (\S+)$")
IOS_RED = re.compile(r"^- FAILED: (\S+) \(")
IOS_FLOW = re.compile(r"^(FLAKY|FAILED TWICE) (\S+)$")
IOS_CRASH = re.compile(r"^(?:##\[error\])?(MettleUp (?:crashed|is not running 40 s after launch).*)")


def read_ios_group(names, log, concl="success", again=False):
    """PURE. read_piece for one iPhone group job: (why it proves nothing or None, {name: state}, finds). FLAKY and
    FAILED TWICE carry the name of a flow file: a file that no name of this group runs counts for every name of it."""
    _here()
    import flows_to_check as ftc
    ok, red, flows, finds, ended = set(), set(), {"FLAKY": set(), "FAILED TWICE": set()}, [], False
    for raw in (log or "").splitlines():
        line = STAMP.sub("", raw.strip())
        ended = ended or line.startswith(IOS_VERDICT)
        for rx, into in ((IOS_OK, ok if ended else set()), (IOS_RED, red)):
            into.update(rx.findall(line))
        for word, flow in IOS_FLOW.findall(line):
            name = ftc.ios_trial_name(flow + ".yaml")
            flows[word] |= {name} if name in names else set(names)
        finds += [("crash", t) for t in IOS_CRASH.findall(line)]
    red |= set() if red else flows["FAILED TWICE"]
    why = (f"it ended {concl}" if concl not in ("success", "failure") else
           "it ran again" if again else
           "it has no log" if log is None else
           "its verdict step never ran" if not ended else
           "it failed with every name green" if concl == "failure" and not finds and set(names) <= ok - red else None)
    if why:
        return why, {n: "red" if n in red | flows["FLAKY"] else "none" for n in names}, finds
    return why, {n: "red" if n in red else "none" if n not in ok else
                 "flaky" if n in flows["FLAKY"] else "green" for n in names}, finds


_IOS = {}


def ios_records(run, whole):
    """(why the run says nothing, or None; one record for each of its group jobs). A whole run or a trial with no
    built app, or with a group that got no Mac, says nothing. A group of a whole run that ran again proves nothing; a
    trial that ran again needs a row (as partial_records). A build that did not pass may have no log: never read. The
    groups that a cancelled run had are read, whatever the others did."""
    key = (run["id"], int(run.get("run_attempt") or 1))
    if key not in _IOS:
        jobs = {j.get("name"): j for j in run_jobs(run["id"])}
        build = jobs.get("build") or {}
        groups = ios_groups_from_log(job_log(build["id"])) if build.get("conclusion") == "success" else None
        if run.get("conclusion") == "cancelled":
            groups = {g: ns for g, ns in (groups or {}).items() if f"checks ({g})" in jobs}
        lost = [g for g in groups or {} if run.get("conclusion") != "cancelled" and (jobs.get(f"checks ({g})") or {}).get("conclusion")
                not in ("success", "failure", "cancelled", "timed_out")]
        why = ("its build job did not pass" if groups is None else "its build job's log does not show the check groups"
               if not groups else f"group {lost[0]} did not run" if lost else None)
        _IOS[key] = why, [] if why else [
            (groups.get(j["name"][8:-1], []), j, log)
            for j, log in earlier_tries(run, jobs.values(), re.compile(r"checks \("))] + [
            (ns, jobs[f"checks ({g})"], job_log_or_none(jobs[f"checks ({g})"])) for g, ns in groups.items()]
    why, got = _IOS[key]
    out = []
    for names, j, log in got:
        again = reran(j, run)
        no, states, finds = read_ios_group(names, log, j.get("conclusion"), again and whole)
        out.append(record(run, states, finds, no, again=again))
    return why, out


def ios_asks(names):
    """PURE. The `only` lists that run these names: a name that ios.yml runs alone gets its own run, and the names
    that ios.yml wants beside another one come with it."""
    import flows_to_check as ftc
    import nightly
    import tryout_plan
    want = set(names) | {ftc.IOS_NEEDS[n] for n in names if n in ftc.IOS_NEEDS}
    if {"ios-r862-help", "ios-gate-qr"} <= want:  # R-1060
        want.add("ios-share-r858")
    alone = sorted(want & ({n for n in nightly.IOS_NIGHT if "," not in n} | set(tryout_plan.RUN_ALONE)))
    rest = sorted(want - set(alone))
    return alone + ([",".join(rest)] if rest else [])


def judge_ios(sha, strict, rows):
    """The verdict of the iPhone, in the shape of judge(). Each name starts from its newest result: the newest whole
    run and the newest run of each night trial (nightly.IOS_NIGHT), on main or of a landing, and every run on the
    release commit."""
    _here()
    import flows_to_check as ftc
    import nightly
    v = {"fix": [], "need": [], "runs": [], "soft": []}
    heads, recs, bases, cut, scopes, main_whole, line = paperwork_heads(sha), [], {}, {}, {}, None, {}
    here = runs_on(heads, "iphone")
    runs = sorted({r["id"]: r for r in main_runs("iphone") + landing_runs("iphone") + here if finished(r)}.values(),
                  key=round_order, reverse=True)

    def read(r, whole):
        why, got = ios_records(r, whole)
        if why:
            say(f"iPhone: passed over run {r['id']}: {why}")
            return False
        for x in got:
            if x["why"]:
                say(f"iPhone: run {r['id']}: the group with {', '.join(sorted(x['states'])[:6])} proves nothing: "
                    f"{x['why']}")
        recs.extend(got)
        ended = r["conclusion"] != "cancelled"
        into = bases if ended else cut
        for p in {p for x in got for p, s in x["states"].items() if ended or s == "red"}:
            if p not in into or round_order(r) > round_order(into[p]):
                into[p] = r
        return ended

    try:
        for title in (nightly.IOS_WHOLE_TITLE, *(f"iPhone trial only={n}" for n in nightly.IOS_NIGHT)):
            whole = title == nightly.IOS_WHOLE_TITLE
            base = next((r for r in runs if LAND_KEY.sub("", r.get("display_title") or "") == title
                         and is_ancestor(r.get("head_sha"), sha) and read(r, whole)), None)
            if base:
                say(f"iPhone: newest finished run of '{title}': {base['id']} on {base['head_sha'][:12]} "
                    f"({base.get('html_url')})")
                main_whole = base if whole else main_whole
                got = other_lines([r for r in runs if LAND_KEY.sub("", r.get("display_title") or "") == title], base, sha,
                                  lambda r: (lambda why, recs: None if why else recs)(*ios_records(r, whole)))
                recs.extend(got)
                line.update({p: x["sha"] for x in got for p in red_in([x])})
        for r in here:
            t = r.get("display_title") or ""
            if r["id"] not in {x["run"] for x in recs} and (t == nightly.IOS_WHOLE_TITLE or IOS_TRIAL_TITLE.match(t)):
                read(r, t == nightly.IOS_WHOLE_TITLE)
    except Exception as e:  # noqa: BLE001 a run that cannot be read is never skipped: the check blocks, naming why
        v["need"].append(f"iPhone: a run on main or on this commit could not be read ({type(e).__name__}: {e}); run the "
                         "check again")
        return v
    recs.sort(key=lambda r: r["at"])
    v["fix"], v["soft"], crashed = judge_records("iphone", recs, strict, rows, sha, "iphone")
    for b in [main_whole] * bool(main_whole) + list(bases.values()):
        if b["id"] not in scopes:
            scopes[b["id"]] = {} if b["head_sha"] in heads else release_scope_of(b["head_sha"], sha)
    first = scopes[main_whole["id"]] if main_whole else {}
    whole = first.get("ios_whole") or [] if main_whole else ["no finished whole run on main or of a landing covers this commit"]
    in_whole = {p for r in recs if main_whole and r["run"] == main_whole["id"] for p in r["states"]}
    ask = {}
    for p in sorted(strict | (set(bases) | set(first.get("ios") or [])) & set(ftc.IOS_TRIAL)):
        base = bases.get(p)
        sc = scopes[base["id"]] if base else first
        touched = {p} if sc.get("ios_whole") or p in (sc.get("ios") or []) else set()
        again = {p} if p in strict and (p in cut and (not base or round_order(cut[p]) > round_order(base)) or p in line
                                        and not (base and is_ancestor(line[p], base["head_sha"]))) else set()
        why = part_open(p, recs, base and base["id"], heads, strict, touched, again, crashed)
        if why and (p in strict or p in touched or p in crashed):
            ask.setdefault(why, []).append(p)
        elif why:
            v["soft"].append(soft("iphone", p, next(r for r in recs if r["run"] == base["id"] and p in r["states"]),
                                  "iphone"))
    if whole:
        v["runs"].append("")
        v["need"].append(f"iPhone: a whole iPhone run on {sha[:12]} is needed: {'; '.join(whole[:3])}: run "
                         f"{workflow_of('iphone')} with `only` empty")
        ask = {w: left for w, ps in ask.items() for left in [[p for p in ps if p not in in_whole]] if left}
    if ask:
        packed = ios_asks([p for ps in ask.values() for p in ps])
        v["runs"] += packed
        v["need"].append("iPhone: " + "; ".join(f"{', '.join(ps)} {why}" for why, ps in ask.items())
                         + f"; run {workflow_of('iphone')} on {sha[:12]} with "
                         + "; ".join(f"`only` = {x}" for x in packed))
    return v


def ios_gate(sha, on_tag=False):
    """The check before TestFlight: exit code 0 = pass. It never waits for a run and never starts one."""
    _here()
    import database_job
    import fix_me
    today = fix_me.today_ist()
    for l in fix_me.report_lines(fix_me.load(), today, "iphone"):  # report lines only: the list no longer blocks
        say("iPhone: " + l)
    rows, _, strict, stops = bugs_and_items(sha, today, "ios")
    if rows is not None:
        v = judge_ios(sha, strict, rows)
        stops += v["fix"] + v["need"] + [w for w in (owner_go(sha, v["soft"], rows, today, on_tag),) if w]
    stops += [w for w in (database_job.check(sha),) if w]  # D14: gym privacy has the same proof on both phones
    for s in stops:
        say("::error::" + s)
    if not stops:
        say("iPhone: every must-pass name and every name of the release's own items is proven")
    return 1 if stops else 0


_ORDER = {}


def _part_order(p):
    """The whole run's own order of parts, for the `only` lists the gate prints (the runner is read once)."""
    _here()
    import flows_to_check as ftc
    if ftc.expected_order not in _ORDER:
        _ORDER[ftc.expected_order] = {q: i for i, q in enumerate(ftc.expected_order())}
    return (_ORDER[ftc.expected_order].get(p, 999), p)


def main():
    event = os.environ.get("GITHUB_EVENT_NAME", "")
    ref_type = os.environ.get("GITHUB_REF_TYPE", "")
    ref_name = os.environ.get("GITHUB_REF_NAME", "")
    skip = os.environ.get("SKIP_PHONE_GATE", "").strip().lower() == "true"

    if skip:
        if event == "workflow_dispatch" and ref_type != "tag":
            say("::warning::Phone-test gate SKIPPED by the manual input skip_phone_gate=true. This build was not proven on the cloud phone.")
            summary(True, "**Skipped on request (manual run).** Nothing here was proven on the cloud phone.")
            return 0
        say(f"skip_phone_gate ignored: only a manual run on a branch may skip (this is a {event} run on a {ref_type})")

    sha = os.environ.get("GITHUB_SHA", "")
    if ref_type == "tag":
        sha = tag_commit(ref_name, sha)
    on_tag = ref_type == "tag"
    if not on_tag and os.environ.get("TAG_MESSAGE"):
        on_tag, TAG["message"] = True, os.environ["TAG_MESSAGE"]
    TAG["version"] = tag_version(ref_name, TAG["message"])
    say(f"commit under release: {sha[:12]} ({ref_type} {ref_name})")

    if "--ios" in sys.argv[1:]:
        return ios_gate(sha, on_tag)
    rc = gate(sha, on_tag)
    write_report(sha)
    return rc


def gate(sha, on_tag=False):
    _here()
    import database_job
    if not (ci_runs(sha) or ci_ancestor(sha)):
        ci_dispatch(sha)  # R-898: start the build check now, so it runs while the phone runs are waited for
    global _LISTS
    deadline, _LISTS, fresh = time.time() + PHONE_WAIT_SECONDS, {}, True
    while True:
        lanes, stops, rows, today = android_verdict(sha)
        todo = [k for k, v in lanes.items() if v["need"] and not v["unread"]]
        # A row or a fix is never waited for: the release stops at once and says what to do.
        done = stops or not todo or time.time() >= deadline or not any(running_runs(sha, k) for k in todo)
        if done and fresh:
            break
        if done:  # the last look reads every list again
            _LISTS.clear()
        else:
            say(f"runs are still going on {sha[:12]}; looking again in {PHONE_POLL_SECONDS} s")
            time.sleep(PHONE_POLL_SECONDS)
        fresh = done
    _LISTS = None
    REPORT["partial"] = {k: ";".join(lanes[k]["runs"]) for k in todo if k in PHONES}
    REPORT["missing"] = todo + (["re-check"] if any(v["unread"] for v in lanes.values()) else []) + (
        ["cause rows or fixes"] if stops else [])
    stops = stops + [b for v in lanes.values() for b in v["need"]]
    go = owner_go(sha, [s for v in lanes.values() for s in v["soft"]], rows, today, on_tag) if rows else None
    if go:
        stops.append(go)
        REPORT["missing"].append("the owner's go")
    if not stops and not ci_ok(sha):
        summary(False, "**Blocked.** The phone test passed, but the build check did not pass on this commit.")
        return 1
    why = database_job.check(sha)
    if why:
        stops.append(why)
        REPORT["missing"].append("database job")
    if not stops:
        summary(True, "Every must-pass part, every part of the release's own items and the journeys are proven on both "
                      "phones (R-1099), and the build check passed with its database job.")
        return 0
    if not REPORT["ci"]:  # R-898: the report says the build check's state too (no waiting here)
        runs = ci_runs(sha)
        REPORT["ci"] = ci_verdict(runs) if runs else (
            "wait" if sha in _CI_STARTED else "pass" if ci_ancestor(sha) else "none")
    for s in stops:
        print("::error::" + s, flush=True)
        lines.append(s)
    summary(False, "**Blocked.** " + "; ".join(stops))
    return 1


if __name__ == "__main__":
    sys.exit(main())
