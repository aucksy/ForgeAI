#!/usr/bin/env python3
"""R-1099 faster-release-check D15: one gym never sees another gym's members.

That is proven by the `database` job of ci.yml (supabase/tests, half of them with a second gym). A build check of notes
or app code skips the job, so the release's own build check may say nothing about it. check(sha) walks back from the
release commit to the newest build check that really ran the job: it must be green, and the supabase folder must be the
same there as in the release. Anything unknown is a reason to stop, never a pass. A run that is still going or was
cancelled says nothing; an older green one on the same supabase folder is still the proof.

Run: python3 scripts/ci/database_job.py [sha]
Self-test: python3 -m unittest discover -s scripts/ci -p 'test_database_job.py'
"""
from __future__ import annotations

import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)

JOB = "database"
MAX_WALK = 100  # commits; one read each, and notes commits mostly have no build check at all


def _git(*args):
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace")


def commits_back(sha):
    """The release commit and its first-parent ancestors, newest first; [] when git cannot say."""
    r = _git("rev-list", "--first-parent", f"--max-count={MAX_WALK}", sha)
    return r.stdout.split() if r.returncode == 0 else []


def same_folder(a, b):
    """True / False, or None when git cannot say."""
    return {0: True, 1: False}.get(_git("diff", "--quiet", a, b, "--", "supabase").returncode)


def _reader():
    import nightly
    pg = nightly._setup()

    def jobs_of(sha):
        """[(run, conclusion of its database job or None = still going)] of a commit's build checks, newest first."""
        out = []
        for r in pg.api(f"/repos/{pg.REPO}/actions/workflows/ci.yml/runs?head_sha={sha}&per_page=30"
                        ).get("workflow_runs", []):
            if r.get("head_sha") != sha:
                continue
            for j in pg.api(f"/repos/{pg.REPO}/actions/runs/{r['id']}/jobs?filter=latest&per_page=100").get("jobs", []):
                if j.get("name") == JOB:
                    out.append((r, j.get("conclusion")))
        return sorted(out, key=lambda x: x[0].get("created_at") or "", reverse=True)
    return jobs_of


def check(sha, jobs_of=None, back=None, same=None):
    """None = proven; else the reason, one plain sentence."""
    try:
        jobs_of = jobs_of or _reader()
        going = False
        commits = (back or commits_back)(sha)
        if not commits:
            return "The database tests are not proven: the commits before this version could not be read."
        for c in commits:
            for run, end in jobs_of(c):
                if end in ("skipped", "cancelled"):
                    continue
                if end is None:
                    going = True
                    continue
                where = f"build check {run.get('id')} on {c[:9]}"
                if end != "success":
                    return f"The database tests, which keep one gym's members hidden from another gym, failed in {where}."
                clean = (same or same_folder)(c, sha)
                if clean:
                    return None
                if clean is None:
                    return f"The database tests are not proven: this version could not be compared with {where}."
                return (f"The database changed after the last database tests ({where})" +
                        ("; the newer tests have not finished." if going else ", so they must run on this version."))
        return (f"The database tests are not proven: no build check in the last {len(commits)} commits " +
                ("has finished them." if going else "ran them."))
    except Exception as e:  # noqa: BLE001 unknown = stop, in plain words, never a pass
        return f"The database tests are not proven: GitHub could not be read ({type(e).__name__}: {str(e)[:100]})."


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    sha = _git("rev-parse", (argv[0] if argv else "origin/main") + "^{commit}").stdout.strip()
    why = check(sha) if sha else "That commit is not here: fetch it first."
    print(why or f"The database tests are green for {sha[:9]}.")
    return 1 if why else 0


if __name__ == "__main__":
    sys.exit(main())
