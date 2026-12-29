"""pose_cloud.py <part> <parts>: runs pose tests (env JOBS = JSON list) side by side on one cloud machine.
A job = {"id": "deadlift_a", "run": [["hinge", "deadlift", "check=2", "sketch", "try={...}"], ["smith", "smith_machine_deadlift"]]}: its steps run one after the other in a folder of its own,
so two tests of one clip never touch each other. "set" = {"specs/x.json": {"camera.yaw": 90}} changes a recipe before the first step; "old" = a commit whose checks are used.
The tools use the paths of the laptop ("D:/Brain/..."): on Linux that is a folder with the name "D:" in the working folder. A first item {"files": zlib + base64 of {"path under tools/exercise-anim": text}} brings tools that are newer than the branch. Out: out/<id>/ with the log, the pictures and the recipes that changed."""
import base64, json, os, shutil, subprocess, sys, time, zlib
from concurrent.futures import ThreadPoolExecutor
from threading import Lock

HERE = os.path.dirname(os.path.abspath(__file__)); EA = os.path.dirname(HERE); OUT = os.path.join(EA, "out", "pose")
CL = "D:/Brain/Projects/mettleup-exercise-clips/"; WT = "D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/"
GIT = Lock()   # two "old" jobs side by side: git refuses the second fetch while the first one runs (run 52634912348, 30 Dec 2026)


def files(r):
    return {os.path.relpath(os.path.join(d, f), r): os.path.getmtime(os.path.join(d, f)) for d, _, n in os.walk(r) for f in n if not f.endswith(".pyc")}


def one(j):
    t = time.time(); root = os.path.join("/tmp/pose", j["id"]); o = os.path.join(OUT, j["id"]); os.makedirs(o, exist_ok=True)
    shutil.copytree(HERE + "/clips", f"{root}/{CL}clips-2026-12-25"); shutil.copytree(HERE + "/tbar", f"{root}/{CL}tbar-chest-supported/tools")
    for d in ("pipeline", "specs"):
        shutil.copytree(f"{EA}/{d}", f"{root}/{WT}{d}", ignore=shutil.ignore_patterns("__pycache__"))
    for f, ch in j.get("set", {}).items():
        p = f"{root}/{WT}{f}"; s = json.load(open(p, encoding="utf8"))
        for k, v in ch.items():
            q = s; *a, l = k.split("."); [q := q[int(x)] if isinstance(q, list) else q[x] for x in a]; q[l] = v
        json.dump(s, open(p, "w", newline="\n"), indent=1)
    if "old" in j:   # the same clip measured with the checks of an older commit: the new file may only add lines
        with GIT: subprocess.run(["git", "fetch", "-q", "--depth=1", "origin", j["old"]], cwd=EA, check=True)
        s = subprocess.run(["git", "show", j["old"] + ":tools/exercise-anim/pipeline/forgeanim/bar_gaps.py"], cwd=EA, check=True, capture_output=True, text=True).stdout
        s += "".join(f"\n\ndef {n}(*a, **k):\n    return {r}\n" for n, r in (("back_line", "{}"), ("camera_checks", "[]")) if f"def {n}(" not in s) + ("" if "\nSPINE = " in s else '\nSPINE = ("spine05", "spine04", "spine03", "spine02", "spine01", "neck01")\n'); open(f"{root}/{WT}pipeline/forgeanim/bar_gaps.py", "w").write(s)
    was = files(root); env = {**os.environ, "OPENBLAS_NUM_THREADS": "1", "OMP_NUM_THREADS": "1", "PYTHONUTF8": "1"}; txt = ""
    for c in j["run"]:
        r = subprocess.run([sys.executable, f"{CL}clips-2026-12-25/tools/{c[0]}.py", *map(str, c[1:])], cwd=root, env=env, capture_output=True, text=True)
        txt += "== " + " ".join(map(str, c)) + "\n" + r.stdout + r.stderr[-3000:] + ("" if r.returncode == 0 else f"\nEXIT {r.returncode}\n")
    open(o + "/log.txt", "w").write(txt)
    for f, m in files(root).items():
        if (f not in was or m != was[f]) and f.endswith((".png", ".json", ".jpg")): shutil.copy(os.path.join(root, f), os.path.join(o, os.path.basename(f)))
    shutil.rmtree(root); bad = [l[:230] for l in txt.splitlines() if "CHECK FAIL" in l or "checks fail" in l or "Error" in l or l.startswith("EXIT")]
    return f"== {j['id']} {time.time() - t:.0f}s\n" + "\n".join(bad)


if __name__ == "__main__":
    J = json.loads(os.environ["JOBS"])
    for f, t in json.loads(zlib.decompress(base64.b64decode(J.pop(0)["files"]))).items() if "files" in J[0] else ():   # tools newer than the branch come along with the list: no push for each small change
        os.makedirs(os.path.dirname(f"{EA}/{f}"), exist_ok=True); open(f"{EA}/{f}", "w", newline="\n").write(t); print("newer than the branch:", f)
    assert len({j["id"] for j in J}) == len(J), "two jobs with one id"
    a, n = int(sys.argv[1]), int(sys.argv[2])
    with ThreadPoolExecutor(os.cpu_count()) as ex:
        for r in ex.map(one, J[a::n]): print(r, flush=True)
