#!/usr/bin/env python3
"""R-1099 faster-release-check 2.6: old rounds of the phone test through the new release judge (phone_gate.judge).

    GITHUB_REPOSITORY=aucksy/ForgeAI python scripts/ci/replay_release_check.py [TF-138 ...]

Reads finished runs only, through `gh` (kept in REPLAY_CACHE); starts nothing. Rounds before 23 Dec 2026 print no scan
line and no end line for the old parts: read_as_new() adds them HERE, never in phone_gate.py. It reads a stopped round
(fail fast) as if every later part had passed, so only the bug's own evidence can block: the harshest reading.
FAKED here: a green round beside a lab run of a few parts; the release commit is the tested commit; nothing was touched since; no release items
(card_ready.release_items), no database_job, no not_working (they come from other branches): the owner's list = the
judge's `soft` reds plus the rows that test_faults.is_open() calls open.
"""
import hashlib
import json
import os
import pathlib
import re
import subprocess
import sys
import tempfile
import types
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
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
ATTEMPT = {}


def gh(path, *more):
    """One read of GitHub, kept on disk: a finished run never changes."""
    name = os.path.join(CACHE, hashlib.sha1(path.encode()).hexdigest())
    if not os.path.exists(name):
        os.makedirs(CACHE, exist_ok=True)
        got = subprocess.run(["gh", "api", *more, path], capture_output=True, check=True).stdout
        pathlib.Path(name).write_bytes(got)
    return pathlib.Path(name).read_bytes().decode("utf-8", "replace")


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


def read_as_new(log, parts, scan_lines):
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
    add += [f"[qa] PART {p.upper()} PASSED on its first try" for p in sorted(parts - reds - ends - skipped)]
    add += scan_lines(finds) + [f"[qa] status outside the u-parts: {out} (red u-parts: read again by the replay)"]
    return pg.OUTSIDE_LINE.sub("", log) + "\n" + "".join(f"Z {x}\n" for x in add)


def install(scan_lines):
    """The judge reads the real runs through gh(); only what the head of this file names is faked."""
    pg.api, pg.api_text = lambda p: json.loads(gh(p)), lambda p: gh(p, "--allow-escape-sequences")
    real_log = pg.job_log_or_none

    def jobs(rid):
        part = f"attempts/{ATTEMPT[rid]}/jobs?" if ATTEMPT.get(rid) else "jobs?filter=latest&"
        return pg.api(f"/repos/{pg.REPO}/actions/runs/{rid}/{part}per_page=100")["jobs"]

    def log(job):
        plan = next(j for j in jobs(job["run_id"]) if j["name"] == "plan")
        entry = next(e for e in pg.matrix_from_plan_log(pg.job_log(plan["id"]))
                     if e["shard"] == pg.PIECE.match(job["name"]).group(1))
        return read_as_new(real_log(job), pg.piece_parts(entry), scan_lines)
    pg.run_jobs, pg.job_log_or_none = jobs, log


def judge_one(rid, lane, attempt, rows, passed_again):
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
             "release_scope_of": lambda b, s: {"whole": [], "parts": [], "journeys": []},
             "is_ancestor": lambda a, b: a == b}  # no fix commit is in the tested commit
    saved = {n: getattr(pg, n) for n in fakes}
    vars(pg).update(fakes)
    try:
        return pg.judge(run["head_sha"], lane, pg.must_pass("android") & held, rows)
    finally:
        vars(pg).update(saved)


def main(argv):
    install(scan_words())
    rows = tf.log_rows("HEAD")
    for name in [n for n in TABLE if not argv or n.split()[0] in argv]:
        mine = [r for r in rows if r["id"] == name.split()[0]]
        print(f"\n== {name}: run {TABLE[name][0]} ({TABLE[name][1]})")
        for title, use, again in (("no row yet", [], False), ("no row, asked parts passed again", [], True),
                                  ("its row, asked parts passed again", mine, True)):
            v = judge_one(*TABLE[name], use, again)
            soft = sorted({s["part"] for s in v["soft"]}) + [r["id"] for r in use if tf.is_open(r)]
            print(f" {title}: {'BLOCKS' if v['fix'] or v['need'] else 'passes'}; owner's list: {' '.join(soft) or '-'}")
            print("".join(f"    {x[:330]}\n" for x in v["fix"] + v["need"]), end="")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
