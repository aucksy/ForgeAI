#!/usr/bin/env python3
"""landing-train E (F406 change 11, R-1091, 18 Dec 2026): one named cancel of a GitHub Actions run.

    python scripts/ci/cancel_run.py <run id> --who <owner | chat session id> --why "<reason>"

This personal repository has no audit log, so who cancelled a run and why is written first as a comment on the run's
commit ("Robot record: cancelled run <id> attempt <n>", then Who, Why, Workflow and Branch lines); only then is the
run cancelled. The landing robot (land.py cancel_record) reads that record and waits for a new push or a re-run
instead of starting the run again. A finished run is left alone. A wrong --who or --why calls nothing.

Exit 0 = cancelled (or already finished), 1 = GitHub refused the record or the cancel, 2 = a wrong argument.
"""
import argparse
import json
import re
import subprocess
import sys

REPO = "repos/aucksy/ForgeAI"
WHO_RE = re.compile(r"owner|(local_)?[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}")
BAD_WHO = ("--who must be owner or your chat session id (for example "
           "local_00000000-0000-0000-0000-000000000000).")
BAD_WHY = ("--why must be 3 to 200 characters, with no @ and no number of 10 or more digits "
           "(no email or phone number).")


def gh_run(args):
    """Runs gh with these words; returns what it printed. A failed gh raises RuntimeError with its error text."""
    p = subprocess.run(["gh", *args], capture_output=True, text=True, encoding="utf-8", errors="replace")
    if p.returncode != 0:
        raise RuntimeError((p.stderr or p.stdout or "").strip()[:300] or f"gh exited {p.returncode}")
    return p.stdout


def good_why(why):
    """PURE. 3 to 200 characters, no "@", no run of 10 or more digits (no email or phone number in a public record)."""
    return 3 <= len(why) <= 200 and "@" not in why and not re.search(r"\d{10,}", why)


def record_text(run_id, attempt, who, why, path, branch):
    """PURE. The 5-line commit comment land.py's record_in reads."""
    return "\n".join((f"Robot record: cancelled run {run_id} attempt {attempt}", f"Who: {who}", f"Why: {why}",
                      f"Workflow: {path}", f"Branch: {branch}"))


def main(argv, gh=None):
    gh = gh or gh_run
    p = argparse.ArgumentParser(prog="python scripts/ci/cancel_run.py",
                                description="Cancel one GitHub Actions run, recording who and why on its commit.")
    p.add_argument("run_id", type=int)
    p.add_argument("--who", required=True, help="owner, or your chat session id")
    p.add_argument("--why", required=True, help="the reason, 3 to 200 characters")
    try:
        args = p.parse_args(argv)
    except SystemExit as e:
        return e.code if isinstance(e.code, int) else 2
    if not WHO_RE.fullmatch(args.who):
        print(BAD_WHO)
        return 2
    if not good_why(args.why):
        print(BAD_WHY)
        return 2
    rid = args.run_id
    run = json.loads(gh(["api", f"{REPO}/actions/runs/{rid}"]) or "{}")
    if run.get("status") == "completed":
        print(f"Run {rid} has already finished ({run.get('conclusion')}); nothing to cancel.")
        return 0
    attempt = run.get("run_attempt") or 1
    sha, path, branch = run["head_sha"], run.get("path") or "", run.get("head_branch") or ""
    text = record_text(rid, attempt, args.who, args.why, path, branch)
    try:
        gh(["api", "-X", "POST", f"{REPO}/commits/{sha}/comments", "-f", f"body={text}"])
    except Exception as e:  # noqa: BLE001
        print(f"Could not write the record on {sha[:12]}: {e}. Nothing was cancelled.")
        return 1
    try:
        gh(["api", "-X", "POST", f"{REPO}/actions/runs/{rid}/cancel"])
    except Exception as e:  # noqa: BLE001
        print(f"Recorded on commit {sha[:12]}, but GitHub refused the cancel: {e}")
        return 1
    name = path.split("@")[0].replace("\\", "/").rsplit("/", 1)[-1]
    print(f"Cancelled run {rid} attempt {attempt} ({name} on {branch}). Recorded on commit {sha[:12]}.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
