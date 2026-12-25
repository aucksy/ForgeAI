#!/usr/bin/env python3
"""R-1275: a normal iPhone build takes the Apple Watch app of the owner's test build off his watch. This says so in time.

It reads the runs of ios-release.yml by title; a watch build has no tag. SENT = a run "Apple Watch test build for Aakash,
upload" whose job `upload` was not skipped.
  (no switch)  in each normal upload: a warning when one was sent, or when it is not known. Always green.
  --stop       after the public release of the watch app: sent, or not known = red.
  --settled    before the beta review: the newest sent watch build must have a green job `watch-after`. The run itself may
               be red: that job proves that the build is marked "internal only", or that nothing was sent.
Env: GITHUB_TOKEN, GITHUB_REPOSITORY. Plan: openspec/changes/apple-watch-first-test-build, design 6.
"""
import argparse
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import phone_gate as pg  # noqa: E402  (its api() tries each read three times)

WORKFLOW = "ios-release.yml"
TITLE = "Apple Watch test build for Aakash"
WORDS = ("When Aakash installs this build, MettleUp leaves his Apple Watch, with each set that the iPhone does not have "
         "yet. Tell him before: open MettleUp on the iPhone, wait until each set is ticked, then update. The watch app "
         "comes back with a new Apple Watch test build from a commit that holds this version.")
NOT_KNOWN = "It is not known if Aakash has an Apple Watch test build."


def is_watch(run):
    """PURE. Is this run of ios-release.yml a watch build (a try or an upload)?"""
    return (run.get("display_title") or "").startswith(TITLE)


def pages(path, key):
    """Each row of a GitHub list, page after page, to its final page."""
    page = 1
    while True:
        rows = pg.api(f"{path}{'&' if '?' in path else '?'}per_page=100&page={page}")[key]
        yield from rows
        if len(rows) < 100:
            return
        page += 1


def sent_at(run, jobs):
    """PURE. The newest attempt of the run that sent a build, or still can; 0 = it sent nothing. An earlier attempt
    counts too: a second start that stops early does not take back what the first one sent."""
    macs = [j for j in jobs if j["name"] == "upload"]
    tries = [j.get("run_attempt") or 1 for j in macs if j.get("conclusion") != "skipped"]
    if tries:
        return max(tries)
    return 0 if macs or run.get("status") == "completed" else run.get("run_attempt") or 1


def is_settled(sent, jobs):
    """PURE. Is the job `watch-after` green, for the newest attempt that sent a build?"""
    ends = {j.get("run_attempt") or 1: j.get("conclusion") for j in jobs
            if j["name"].startswith("watch-after") and j.get("conclusion") != "skipped"}
    return bool(ends) and max(ends) >= sent and ends[max(ends)] == "success"


def newest_sent():
    """(run number, is it settled) of the newest sent watch build, or None."""
    for run in pages(f"/repos/{pg.REPO}/actions/workflows/{WORKFLOW}/runs", "workflow_runs"):
        if is_watch(run) and run["display_title"].endswith(", upload"):
            jobs = list(pages(f"/repos/{pg.REPO}/actions/runs/{run['id']}/jobs?filter=all", "jobs"))
            sent = sent_at(run, jobs)
            if sent:
                return run["run_number"], is_settled(sent, jobs)
    return None


def verdict(found, known, stop, settled):
    """PURE. (exit code, the line). found = newest_sent()."""
    mark = "::error::" if stop else "::warning::"
    if not known:
        if settled:
            return 1, f"::error::{NOT_KNOWN} Start this job again."
        return int(stop), f"{mark}{NOT_KNOWN} If he has one: {WORDS}"
    if not found:
        return 0, "No Apple Watch test build yet."
    number, checked = found
    if not settled:
        return int(stop), mark + WORDS
    if checked:
        return 0, f"The Apple Watch test build {number} is checked."
    return 1, (f"::error::The Apple Watch test build {number} is not checked yet. Start its job watch-after again, then "
               "this one.")


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument("--summary")
    how = ap.add_mutually_exclusive_group()
    how.add_argument("--stop", action="store_true")
    how.add_argument("--settled", action="store_true")
    a = ap.parse_args(argv)
    found, known = None, True
    try:
        found = newest_sent()
    except Exception as e:  # any answer that cannot be read means "not known", never a traceback in a normal upload
        known = False
        print(f"GitHub gave no list of runs: {type(e).__name__}", file=sys.stderr)
    code, line = verdict(found, known, a.stop, a.settled)
    print(line)
    if a.summary and line.startswith("::"):
        with open(a.summary, "a", encoding="utf-8") as f:
            f.write(line.split("::", 2)[2] + "\n")
    return code


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
