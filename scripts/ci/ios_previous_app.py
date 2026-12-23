#!/usr/bin/env python3
"""The previous release's iPhone simulator app, for the trial ios-update (R-1099, faster-release-check D14).

ios-update saves a workout in the previous release's app, installs today's app over it and reads the workout back. So it
needs the simulator app of the previous release. That app is a file of the release itself (asset_name below) once a green
ios-update run has kept it; before that the trial builds it from the release's tag. The build runs the build steps of
THAT TAG's own ios.yml, read from the tag, so an old release is always built the way it was built then and no second copy
of the build steps can drift.

Usage: ios_previous_app.py find <HEAD commit>             the newest published release this app can come after; writes
                                                          PREV_TAG, PREV_FILE and PREV_KEPT (1 = the file is there)
       ios_previous_app.py build <tag checkout> <file>    builds that checkout's app and packs it into <file>
       ios_previous_app.py unpack <file> <folder> <tag>   unpacks a kept file, checks its version, writes PREV_APP
Lines go to $GITHUB_ENV. Reads GITHUB_REPOSITORY and GITHUB_TOKEN (optional: the repo is public).
"""
from __future__ import annotations

import glob
import json
import os
import plistlib
import re
import subprocess
import sys
import tarfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
API = os.environ.get("GITHUB_API_URL", "https://api.github.com")
TAG = re.compile(r"^v(\d+)\.(\d+)\.(\d+)$")
# The steps of ios.yml that make the app, in the file's order. A tag without one of them stops the build with its name.
STEPS = ["Install JS dependencies", "Exercise pictures (RepDB, fetched at build time)", "Test-only links (QA stand-ins)",
         "Make the iPhone project (expo prebuild, CI only)", "CocoaPods", "Build for the iPhone simulator"]


def version(text: str):
    m = TAG.match(text if text.startswith("v") else "v" + text)
    return tuple(int(x) for x in m.groups()) if m else None


def asset_name(tag: str) -> str:
    return f"mettleup-ios-simulator-{tag}.tgz"


def pick(releases, tag_commits, head: str, app_version: str):
    """(tag, kept?) of the newest published release not newer than this app and not this very commit, or (None, False)."""
    mine = version(app_version)
    best = None
    for r in releases or []:
        tag = r.get("tag_name") or ""
        v = version(tag) if tag.startswith("v") else None
        if v is None or r.get("draft") or r.get("prerelease") or v > mine or tag_commits.get(tag) == head:
            continue
        if best is None or v > best[0]:
            kept = any(a.get("name") == asset_name(tag) and a.get("state", "uploaded") == "uploaded"
                       for a in r.get("assets") or [])
            best = (v, tag, kept)
    return (best[1], best[2]) if best else (None, False)


def tag_commits(ls_remote: str) -> dict:
    """{tag: commit} of `git ls-remote --tags`; an annotated tag's own commit is its ^{} line."""
    out = {}
    for line in ls_remote.splitlines():
        sha, _, ref = line.partition("\t")
        name = ref.replace("refs/tags/", "", 1)
        if name.endswith("^{}"):
            out[name[:-3]] = sha
        else:
            out.setdefault(name, sha)
    return out


def build_steps(workflow, action) -> list[dict]:
    """[{name, run, cwd, env, shell}] that build the app: ios.yml's STEPS; the pictures action gives its own run steps."""
    have = {s.get("name"): s for s in workflow["jobs"]["build"]["steps"]}
    out = []
    for name in STEPS:
        if name not in have:
            raise SystemExit(f"::error::the previous release's ios.yml has no step '{name}'")
        s = have[name]
        parts = [s] if "run" in s else [a for a in action["runs"]["steps"] if "run" in a]
        for p in parts:
            env = {k: str(v) for k, v in (p.get("env") or {}).items()}
            if "${{" in p["run"] or any("${{" in v for v in env.values()):
                raise SystemExit(f"::error::step '{name}' of the previous release needs GitHub's own values")
            out.append({"name": name, "run": p["run"], "cwd": p.get("working-directory", "."), "env": env})
    return out


def env_lines(text: str) -> dict:
    """KEY=VALUE lines a step wrote to $GITHUB_ENV."""
    return dict(ln.split("=", 1) for ln in text.splitlines() if "=" in ln)


def app_version_of(app: str) -> str:
    with open(os.path.join(app, "Info.plist"), "rb") as f:
        return plistlib.load(f)["CFBundleShortVersionString"]


def say(**kv):
    lines = [f"{k}={v}" for k, v in kv.items()]
    print("\n".join(lines))
    if os.environ.get("GITHUB_ENV"):
        with open(os.environ["GITHUB_ENV"], "a", encoding="utf-8") as f:
            f.write("\n".join(lines) + "\n")


def find(head: str) -> int:
    repo = os.environ.get("GITHUB_REPOSITORY", "aucksy/ForgeAI")
    req = urllib.request.Request(f"{API}/repos/{repo}/releases?per_page=30",
                                 headers={"Accept": "application/vnd.github+json"})
    if os.environ.get("GITHUB_TOKEN"):
        req.add_header("Authorization", "Bearer " + os.environ["GITHUB_TOKEN"])
    with urllib.request.urlopen(req, timeout=60) as r:
        releases = json.load(r)
    refs = subprocess.run(["git", "ls-remote", "--tags", "origin", "v*"], cwd=ROOT, check=True, capture_output=True,
                          text=True).stdout
    mine = json.loads((ROOT / "apps/mobile/app.json").read_text(encoding="utf-8"))["expo"]["version"]
    tag, kept = pick(releases, tag_commits(refs), head, mine)
    if not tag:
        print(f"::error::no published release comes before this app ({mine})")
        return 1
    say(PREV_TAG=tag, PREV_FILE=asset_name(tag), PREV_KEPT=int(kept))
    return 0


def build(src: str, out_file: str) -> int:
    import yaml
    src = os.path.abspath(src)
    wf = yaml.safe_load(Path(src, ".github/workflows/ios.yml").read_text(encoding="utf-8"))
    action = yaml.safe_load(Path(src, ".github/actions/exercise-pictures/action.yml").read_text(encoding="utf-8"))
    tmp = os.path.join(os.environ["RUNNER_TEMP"], "prevbuild")
    logs = os.path.join(os.environ["OUT"], "previous-app-build")
    os.makedirs(tmp, exist_ok=True)
    os.makedirs(logs, exist_ok=True)
    env_file = os.path.join(tmp, "github-env.txt")
    Path(env_file).write_text("", encoding="utf-8")
    base = {k: v for k, v in os.environ.items() if k not in ("APP", "TRYOUT_FLOWS")}
    # ONLY empty = the plain test build, as a whole run builds it.
    base.update(GITHUB_WORKSPACE=src, RUNNER_TEMP=tmp, OUT=logs, GITHUB_ENV=env_file, ONLY="")
    for s in build_steps(wf, action):
        print(f"--- {s['name']}", flush=True)
        env = {**base, **env_lines(Path(env_file).read_text(encoding="utf-8")), **s["env"]}
        rc = subprocess.run(["bash", "--noprofile", "--norc", "-eo", "pipefail", "-c", s["run"]],
                            cwd=os.path.join(src, s["cwd"]), env=env).returncode
        if rc:
            print(f"::error::the previous release's app did not build: step '{s['name']}' ended with {rc}")
            return rc
    app = env_lines(Path(env_file).read_text(encoding="utf-8")).get("APP", "")
    if not app or not os.path.isdir(app):
        print("::error::the previous release's build made no app")
        return 1
    with tarfile.open(out_file, "w:gz") as t:
        t.add(app, arcname=os.path.basename(app))
    print(f"packed {out_file} ({os.path.getsize(out_file) // 1000000} MB)")
    return 0


def unpack(file: str, folder: str, tag: str) -> int:
    os.makedirs(folder, exist_ok=True)
    # The Mac's own tar keeps the app's run bits and links as they were packed.
    subprocess.run(["tar", "-xzf", file, "-C", folder], check=True)
    apps = sorted(glob.glob(os.path.join(folder, "*.app")))
    if len(apps) != 1:
        print(f"::error::{file} holds {len(apps)} apps, not 1")
        return 1
    got = app_version_of(apps[0])
    if "v" + got != tag:
        print(f"::error::the previous app is version {got}, not {tag}")
        return 1
    say(PREV_APP=os.path.abspath(apps[0]))
    return 0


def main(argv) -> int:
    cmds = {"find": (find, 1), "build": (build, 2), "unpack": (unpack, 3)}
    if not argv or argv[0] not in cmds or len(argv) - 1 != cmds[argv[0]][1]:
        print(__doc__)
        return 2
    return cmds[argv[0]][0](*argv[1:])


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
