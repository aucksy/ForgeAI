#!/usr/bin/env python3
"""R-1099 faster-release-check 2.6: old rounds and old releases of the phone test through the new release check.

    GITHUB_REPOSITORY=aucksy/ForgeAI python scripts/ci/replay_release_check.py [TF-138 ...]
    GITHUB_REPOSITORY=aucksy/ForgeAI python scripts/ci/replay_release_check.py --releases [0.86.0 ...]

Reads finished runs only, through `gh` (kept in REPLAY_CACHE); starts nothing. REAL here: phone_gate's judges,
card_ready.release_items, not_working.build, database_job.check and git. Faked, because it cannot work on an old commit:
  - rounds before 23 Dec 2026 print no scan line and no end line for the old parts: read_as_new() adds them HERE. For a
    fault it reads a stopped round (fail fast) as if every later part had passed, so only the bug's own evidence can
    block: the harshest reading. For a release a part that never ran stays "none";
  - the last release tag is the newest one that git finds BEHIND the old commit (card_check takes the newest of all);
  - 28 old app bugs have no plain words for his list, which would stop every old list: they get stand-in words;
  - for an Android fault: the release commit is the tested commit, nothing was touched since, the other phone and the
    journeys are not judged, a green round stands beside a lab run of a few parts, and names that the run did not hold
    ask for nothing. The two iPhone faults run on their real runs of that day.
Read as today, not as of then: must_pass.json, the flow maps (the checked-out folder) and the cards (origin/main).
"""
import datetime
import functools
import hashlib
import json
import os
import pathlib
import re
import subprocess
import sys
import tempfile
import types
import urllib.error
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import card_check as cc  # noqa: E402
import card_ready as cr  # noqa: E402
import database_job as dj  # noqa: E402
import not_working as nw  # noqa: E402
import phone_gate as pg  # noqa: E402
import test_faults as tf  # noqa: E402

CACHE = os.environ.get("REPLAY_CACHE") or os.path.join(tempfile.gettempdir(), "frc-replay")
# fault: (run, phone, the attempt to read: 0 = the newest, as the gate reads it)
TABLE = {
    "TF-161": (50469019191, "owner", 0), "TF-158": (50458427235, "owner", 0), "TF-035": (47740051953, "default", 0),
    "TF-138": (50219836127, "owner", 1), "TF-138 re-run": (50219836127, "owner", 0),
    "TF-138 lab": (50594850214, "default", 0), "TF-221": (49760994689, "owner", 0),
    "TF-224": (50411572886, "default", 0), "TF-088": (49051917125, "owner", 0), "TF-121": (50617061527, "default", 0),
    "TF-216": (50742140778, "default", 0), "TF-210 first": (50858034600, "default", 1),
    "TF-210": (50858034600, "default", 0), "TF-181": (50606559596, "default", 0), "TF-213": (50694545460, "default", 0),
    "TF-030": (47690488006, "owner", 0), "TF-085": (49024090248, "owner", 0)}
IOS_TABLE = {"TF-032": 47681488808, "TF-183": 50607538547, "TF-183 first": 50579614474}
RELEASES = {f"0.{n}.0": f"v0.{n}.0" for n in (86, 85, 84, 83, 82, 81)}
IOS_RELEASES = {"0.86.0": "9636b01d4", "0.84.0": "a154e368c", "0.83.0": "v0.83.0", "0.82.0": "v0.82.0",
                "0.81.0": "10599fea1"}  # the newest green ios-release.yml run of each; 0.85.0 had none
ATTEMPT = {}
CLOCK = {"now": "", "stopped_parts": "green"}  # now: only the runs that had ended by then exist


def gh(path, *more):
    """One read of GitHub, kept on disk: a finished run never changes."""
    name = os.path.join(CACHE, hashlib.sha1(path.encode()).hexdigest())
    if not os.path.exists(name):
        os.makedirs(CACHE, exist_ok=True)
        got = subprocess.run(["gh", "api", *more, path], capture_output=True)
        if got.returncode:
            code = re.search(rb"HTTP (\d+)", got.stderr)
            raise urllib.error.HTTPError(path, int(code.group(1)) if code else 0, got.stderr.decode()[:200], None, None)
        pathlib.Path(name).write_bytes(got.stdout)
    return pathlib.Path(name).read_bytes().decode("utf-8", "replace")


def api_then(path):
    """gh(), with the runs as they were at CLOCK["now"]: a run that had not ended by then is still going."""
    now = CLOCK["now"]
    if now and "/workflows/" in path and "/runs?" in path:
        path += "&created=%3C%3D" + now
    data = json.loads(gh(path))
    for r in data.get("workflow_runs", []) if now else []:
        if r["updated_at"] > now:
            r.update(status="in_progress", conclusion=None)
    return data


def scan_words():
    """qa_report.scan_lines (task 1.1): from this commit, else from the branch that holds it."""
    for ref in ("HEAD", "origin/fix/frc-runner"):  # today's words
        src = subprocess.run(["git", "show", f"{ref}:apps/mobile/qa/qa_report.py"], cwd=tf.ROOT, capture_output=True,
                             check=True).stdout.decode("utf-8")
        if "def scan_lines" in src:
            break
    mod = types.ModuleType("qa_report_new")
    mod.__file__ = os.path.join(tf.ROOT, "apps/mobile/qa/qa_report.py")
    exec(compile(src, "qa_report.py", "exec"), mod.__dict__)  # noqa: S102 our own file
    return mod.scan_lines


def read_as_new(log, parts, scan_lines, concl=""):
    """An old piece log with the lines today's runner prints (96065cb48) added at its end."""
    if log is None or pg.SCAN_CLEAN.search(log) or pg.SCAN_FOUND.search(log):
        return log
    parts, reds = {p.lower() for p in parts}, set()
    ends = {(m.group(1) or m.group(2)).lower() for rx in (pg.UPART_GREEN, pg.UPART_RED) for m in rx.finditer(log)}
    for name in re.findall(r"Z \[qa\] PART (\S+) FAILED", log):
        n = name.lower()
        own = n if n in parts else ("uatc" if "uatc" in parts else "") if n.startswith("uat") else max(
            (p for p in parts if n.startswith(p)), key=len, default="")
        reds |= {own} - ends - {""}
    finds, on = [], False
    for line in log.splitlines():
        on = "JS-ERROR SCAN: " in line and "finding(s)" in line or on and "Z [qa]   " in line
        if on and "Z [qa]   " in line:
            finds.append(line.split("[qa]", 1)[1].strip())
    skipped = {m.group(1).lower() for m in pg.PART_LINE.finditer(log) if m.group(2) == "SKIPPED"}
    out = int(bool(finds) or pg.OUTSIDE_LINE.findall(log) == ["1"] and not reds)
    add = [f"[qa] PART {p.upper()} FAILED" for p in sorted(reds)]
    whole = concl == "success" or pg.OUTSIDE_LINE.search(log) and pg.FAIL_FAST not in log  # the runner came to its end
    ran = parts if CLOCK["stopped_parts"] == "green" or whole else {
        m.group(1).lower() for m in pg.PART_LINE.finditer(log) if m.group(2) == "PASSED"}
    add += [f"[qa] PART {p.upper()} PASSED on its first try" for p in sorted((parts & ran) - reds - ends - skipped)]
    add += scan_lines(finds) + [f"[qa] status outside the u-parts: {out} (red u-parts: read again by the replay)"]
    return pg.OUTSIDE_LINE.sub("", log) + "\n" + "".join(f"Z {x}\n" for x in add)


def install(scan_lines):
    """The judge reads the real runs through gh(); only what the head of this file names is faked."""
    pg.api, pg.api_text = api_then, lambda p: gh(p, "--allow-escape-sequences")
    real_log = pg.job_log_or_none

    def jobs(rid):
        part = f"attempts/{ATTEMPT[rid]}/jobs?" if ATTEMPT.get(rid) else "jobs?filter=latest&"
        return pg.api(f"/repos/{pg.REPO}/actions/runs/{rid}/{part}per_page=100")["jobs"]

    def log(job):
        if not pg.PIECE.match(job["name"]):
            return real_log(job)  # an iPhone group: its old lines are read as they are
        plan = next(j for j in jobs(job["run_id"]) if j["name"] == "plan")
        entry = next(e for e in pg.matrix_from_plan_log(pg.job_log(plan["id"]))
                     if e["shard"] == pg.PIECE.match(job["name"]).group(1))
        return read_as_new(real_log(job), pg.piece_parts(entry), scan_lines, job["conclusion"])
    def tag_behind(head="HEAD"):
        name = cr.git("describe", "--tags", "--match", "v[0-9]*.[0-9]*.[0-9]*", "--abbrev=0", f"{head}^").strip()
        return name or None
    pg.run_jobs, pg.job_log_or_none, cc.last_release_tag_before_head = jobs, log, tag_behind
    # the same answer as the compare API, from this folder's git
    pg.is_ancestor = cr.git_is_ancestor = functools.lru_cache(maxsize=None)(cr.git_is_ancestor)


def with_words(rows):
    return [{**r, **{k: f"(stand-in: {r['id']})" for k in tf.missing_words(r)}} if r["verdict"] == "APP_BUG" else r
            for r in rows]


def known(sha, softs, rows, today):
    """(ids of the bugs, the unknown reds) on his list, from the real not_working.build."""
    items = nw.build(sha, softs, with_words(rows), today)["items"]
    return [i["id"] for i in items if i["kind"] == "bug"], [i["id"] for i in items if i["kind"] == "unknown"]


_ITEMS = {}


def items_of(sha, rows, today, key):
    """The real bugs_and_items, on these rows: (strict names, blocks)."""
    pg.fault_rows = lambda: rows
    cr_items = cr.release_items
    at = (sha, key, tuple(r["id"] for r in rows))
    if at not in _ITEMS:
        cr.release_items = lambda s: cr_items(s, rows=rows)
        try:
            got = pg.bugs_and_items(sha, today, key)
        finally:
            cr.release_items = cr_items
        _ITEMS[at] = got[2], got[3], got[1]
    return _ITEMS[at][:2]


def judge_one(rid, lane, attempt, rows, passed_again, strict):
    """The judge on one old run, as if its commit were the release. passed_again = the parts it asks for then passed."""
    pg._ROUNDS.clear(), pg._PARTIALS.clear()
    ATTEMPT[rid] = attempt
    run = dict(pg.api(f"/repos/{pg.REPO}/actions/runs/{rid}"))
    run.update({"run_attempt": attempt, "conclusion": "failure"} if attempt else {})
    whole, reader, records = "(partial" not in run["display_title"], pg.round_reader, pg.partial_records
    held = {p.lower() for e in reader(run)[1] for p in pg.piece_parts(e)} if whole else {
        p for r in records(run) for p in r["states"]}
    green = {**run, "id": 1, "conclusion": "success", "run_attempt": 1, "display_title": "Device QA"}
    late = {**run, "id": 2, "created_at": "2026-12-31T00:00:00Z", "run_attempt": 1,
            "display_title": f"Device QA (partial x, api 34, profile {lane})"}
    fine = read_as_new("", held, lambda finds: ["[qa] SCAN CLEAN"])
    one = ([{"name": n, "conclusion": "success"} for n in ("plan", "build", "device-qa (all)")],
           [{"shard": "all", "parts": " ".join(held), "only": "", "extra": ""}], {"all": fine})
    fakes = {"round_reader": lambda r: one if r["id"] == 1 else reader(r), "say": lambda m: None,
             "partial_records": lambda r: records(r) if r["id"] != 2 else [
                 pg.record(r, {p: "green" for p in held}, [], None)],
             "lane_runs": lambda k: [run if whole else green], "paperwork_heads": lambda s: [s],
             "runs_on": lambda heads, k: ([] if whole else [run]) + ([late] if passed_again else []),
             "release_scope_of": lambda b, s: {"whole": [], "parts": [], "journeys": []}}
    saved = {n: getattr(pg, n) for n in fakes}
    vars(pg).update(fakes)
    try:
        return pg.judge(run["head_sha"], lane, strict & held, rows)
    finally:
        vars(pg).update(saved)


def show(title, tf_id, blocks, stops, sha, softs, rows, today):
    """One replay of a fault: what stops the release for it, and whether his list says it. A stop from the bug of a
    release item counts here only when it names this fault: the others would hide a silent one."""
    mine = [b for b in stops if re.search(rf"\b{tf_id}\b", b)]
    blocks, other = blocks + mine, len(stops) - len(mine)
    bugs, unknown = known(sha, softs, rows, today)
    said = "on his list" if tf_id in bugs else "an unknown red is on his list" if unknown else "NOT on his list"
    print(f" {title}: {'BLOCKS' if blocks else 'passes'}; {said}; the list: {len(bugs)} app bugs, "
          f"unknown causes: {' '.join(unknown) or '-'}; {other} stops for other faults")
    print("".join(f"    {b[:300]}\n" for b in blocks), end="")
    if not blocks and tf_id not in bugs and not unknown:
        print("    *** THROUGH AND SILENT ***")


def faults(argv):
    rows = tf.log_rows("HEAD")
    for name in [n for n in TABLE if not argv or n.split()[0] in argv]:
        (rid, lane, attempt), tf_id = TABLE[name], name.split()[0]
        run = pg.api(f"/repos/{pg.REPO}/actions/runs/{rid}")
        sha, today = run["head_sha"], run["created_at"][:10]
        print(f"\n== {name}: run {rid} ({lane}) on {sha[:9]}; database job: {dj.check(sha) or 'green'}")
        for title, again in (("no row yet", False), ("no row, asked parts passed again", True),
                             ("its row, asked parts passed again", True)):
            use = rows if title.startswith("its") else [r for r in rows if r["id"] != tf_id]
            strict, stops = items_of(sha, use, today, "parts")
            v = judge_one(rid, lane, attempt, use, again, strict)
            show(title, tf_id, v["fix"] + v["need"], stops, sha, v["soft"], use, today)
    for name in [n for n in IOS_TABLE if not argv or n.split()[0] in argv]:
        tf_id = name.split()[0]
        run = pg.api(f"/repos/{pg.REPO}/actions/runs/{IOS_TABLE[name]}")
        sha, today, CLOCK["now"] = run["head_sha"], run["created_at"][:10], run["updated_at"]
        print(f"\n== {name}: run {run['id']} (iPhone, '{run['display_title']}') on {sha[:9]}")
        for title in ("no row yet", "its row"):
            use = rows if title == "its row" else [r for r in rows if r["id"] != tf_id]
            strict, stops = items_of(sha, use, today, "ios")
            pg._IOS.clear(), pg._HEADS.clear()
            v = pg.judge_ios(sha, strict, use)
            show(title, tf_id, v["fix"] + v["need"], stops, sha, v["soft"], use, today)
        CLOCK["now"] = ""
    return 0


def minutes(only):
    """The phone minutes of one run with these parts (pack_runs' own numbers), without its build."""
    import flows_to_check as ftc
    import qa_shards
    parts = [p for p in only.split(",") if p] or [p for p in ftc.expected_order() if p != "uat"]
    chain = [ftc.CHAIN.index(p) for p in parts if p in ftc.CHAIN]
    return (pg.CHAIN_MINUTES * (max(chain) + 1) / len(ftc.CHAIN) if chain else 0) + sum(
        qa_shards.PART_MINUTES.get(p) or pg.OLD_MINUTES.get(p) or pg.UNKNOWN_MINUTES
        for p in parts if p not in ftc.CHAIN)


def when_of(stamp):
    return datetime.datetime.fromisoformat(stamp.replace("Z", "+00:00"))


def spent(workflow, since, until, job):
    """The runs of this workflow in the release's hours: [(run, minutes of its phone jobs)]."""
    CLOCK["now"] = ""
    got = pg.api(f"/repos/{pg.REPO}/actions/workflows/{workflow}/runs?per_page=100&created={since}..{until}")
    out = []
    for r in got["workflow_runs"]:
        jobs = pg.api(f"/repos/{pg.REPO}/actions/runs/{r['id']}/jobs?filter=all&per_page=100")["jobs"]
        out.append((r, sum((when_of(j["completed_at"]) - when_of(j["started_at"])).total_seconds() / 60 for j in jobs
                           if j["name"].startswith(job) and j["completed_at"] and j["conclusion"] != "skipped")))
    return out


def report(sha, softs, rows, today, stops):
    bugs, unknown = known(sha, softs, rows, today)
    print(f"  stops from bugs and items: {len(stops)}")
    print("".join(f"     {x[:260]}\n" for x in stops[:14]), end="")
    print(f"  his list: app bugs {' '.join(bugs) or '-'}; unknown {' '.join(unknown) or '-'}; "
          f"database job: {dj.check(sha) or 'green'}")


def release(version, all_rows):
    sha = cr.git("rev-parse", RELEASES[version] + "^{commit}").strip()
    ups = [r for r in pg.api(f"/repos/{pg.REPO}/actions/workflows/release-apk.yml/runs?per_page=100")["workflow_runs"]
           if r["head_sha"] == sha]
    start = when_of(cr.git("log", "-1", "--format=%cI", sha).strip()).astimezone(datetime.timezone.utc).strftime(
        "%Y-%m-%dT%H:%M:%SZ")
    end = max(r["created_at"] for r in ups)
    print(f"\n==== {version} {sha[:9]}: its commit {start}, its last upload run {end}")
    for when, at in (("when its commit was made", start), ("when it was uploaded", end)):
        CLOCK["now"], today = at, at[:10]
        pg._ROUNDS.clear(), pg._PARTIALS.clear()
        rows = [r for r in all_rows if r["date"] <= today]
        strict, stops = items_of(sha, rows, today, "parts")
        softs = []
        print(f" -- {when}")
        for lane in pg.NIGHTLY_LANES:
            v = pg.judge_journeys(sha, rows, today) if lane == "journeys" else pg.judge(sha, lane, strict, rows)
            softs += v["soft"]
            cost = "" if lane == "journeys" else f" = {sum(map(minutes, v['runs'])):.0f} phone minutes"
            print(f"  {lane}: runs {v['runs']}{cost}; causes owed: {len(v['fix'])}")
            print("".join(f"     {x[:420]}\n" for x in v["fix"][:12] + v["need"]), end="")
        report(sha, softs, rows, today, stops)
    if version in IOS_RELEASES:
        ios = cr.git("rev-parse", IOS_RELEASES[version] + "^{commit}").strip()
        CLOCK["now"] = ""
        CLOCK["now"] = next(r["created_at"] for r in pg.api(
            f"/repos/{pg.REPO}/actions/workflows/ios-release.yml/runs?per_page=100")["workflow_runs"]
            if r["head_sha"] == ios and r["conclusion"] == "success")
        today = CLOCK["now"][:10]
        rows = [r for r in all_rows if r["date"] <= today]
        strict, stops = items_of(ios, rows, today, "ios")
        v = pg.judge_ios(ios, strict, rows)
        print(f" -- iPhone {ios[:9]} at its upload {CLOCK['now']}: runs {v['runs']}")
        print("".join(f"     {x[:420]}\n" for x in v["fix"][:12] + v["need"]), end="")
        report(ios, v["soft"], rows, today, stops)
    for wf, job in (("qa-device.yml", "device-qa"), ("ios.yml", "checks")):
        got = spent(wf, start, end, job)
        near = [(r, m) for r, m in got if r["head_sha"] == sha or r["head_branch"] in ("main", RELEASES[version])]
        print(f" really run between the two ({wf}): {len(got)} runs; on main or this commit {len(near)}, "
              f"{sum(m for _, m in near):.0f} phone minutes")
        for r, m in near[:30]:
            print(f"     {r['id']} {r['head_sha'][:9]} {r['conclusion']} {m:.0f} min: {r['display_title'][:110]}")


def main(argv):
    install(scan_words())
    pg.say = lambda m: None
    if "--releases" not in argv:
        return faults(argv)
    CLOCK["stopped_parts"], pg.LANE_PAGES = "as they ended", 3
    rows = tf.log_rows("HEAD")
    for version in [a for a in argv if a in RELEASES] or RELEASES:
        release(version, rows)
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(line_buffering=True)
    sys.exit(main(sys.argv[1:]))
