"""wait-guard (R-1073) replay, read-only: the old and the new owed-lock hold on every waiting land/ branch, day by day.
Run from anywhere, after the wait-guard edits (tasks 1.1 to 1.3):  python replay_hold.py <repo root> > replay.txt
Old = origin/main's fault log + the old rule (no files known). New = this checkout's fault log + the branch's own files.
Rows of origin/land/flaky-fence that main does not have yet (TF-119, TF-120, ...) are added to both, as if it landed."""
import re
import subprocess
import sys

ROOT = sys.argv[1]
sys.path.insert(0, ROOT + "/scripts/ci")
import land  # noqa: E402
import test_faults as tf  # noqa: E402

DAYS = ("2026-12-18", "2026-12-19", "2026-12-20", "2026-12-21", "2026-12-23", "2026-12-25")


def git(*a):
    return subprocess.run(["git", *a], cwd=ROOT, capture_output=True, text=True, encoding="utf-8",
                          errors="replace").stdout


git("fetch", "-q", "origin", "+refs/heads/main:refs/remotes/origin/main",
    "+refs/heads/land/*:refs/remotes/origin/land/*", "--prune")
old_rows = tf.load(git("show", "origin/main:" + tf.LOG_PATH))
with open(ROOT + "/" + tf.LOG_PATH, encoding="utf-8") as f:
    new_rows = tf.load(f.read())
have = {r["id"] for r in old_rows}
extra = [r for r in tf.load(git("show", "origin/land/flaky-fence:" + tf.LOG_PATH)) if r["id"] not in have]
old_rows, new_rows = old_rows + extra, new_rows + [r for r in extra if r["id"] not in {x["id"] for x in new_rows}]
print("rows added from land/flaky-fence:", ", ".join(r["id"] for r in extra) or "none")
print("owed after wait-guard:", ", ".join(f"{r['id']} due {tf.owed_due(r)} ({tf.lock_area(r)})"
                                          for r in new_rows if str(r.get("lock", "")).startswith("owed:")))
print("H = held, - = lands. Each cell: old/new. 'touch' = the branch's own files in each area.")
print(f"{'branch':34} {'touch phone/tests/cards/checks':31} " + " ".join(f"{d[5:]:>9}" for d in DAYS))
counts = {d: [0, 0] for d in DAYS}
for ref in git("for-each-ref", "--format=%(refname:short)", "refs/remotes/origin/land/").split():
    b = ref[len("origin/"):]
    base = git("merge-base", "origin/main", ref).strip()
    paths = git("diff", "--name-only", base, ref).splitlines() if base else None  # None: not known, held as the robot does
    tip = git("log", "-1", "--format=%B", ref)
    brows = tf.load(git("show", f"{ref}:{tf.LOG_PATH}"))
    touch = "?" if paths is None else "/".join(str(sum(1 for p in paths if tf.in_area(a, p)))
                                               for a in ("phone", "tests", "cards", "checks"))
    cells = []
    for d in DAYS:
        old = land.owed_hold(old_rows, brows, b, tip, d, None)
        new = land.owed_hold(new_rows, brows, b, tip, d, paths)
        counts[d][0] += bool(old)
        counts[d][1] += bool(new)
        ids = ",".join(x[3:] for x in re.findall(r"TF-\d+", new or ""))
        cells.append(f"{'H' if old else '-'}/{'H' if new else '-'}{'(' + ids + ')' if new else ''}")
    print(f"{b:34} {touch:31} " + " ".join(f"{c:>9}" for c in cells))
print("held old/new: " + "; ".join(f"{d}: {o}/{n}" for d, (o, n) in counts.items()))
