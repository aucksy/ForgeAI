#!/usr/bin/env python3
"""R-931 deploy gate (main chat, 6 Dec 2026): an admin-panel or website Worker deploy is judged by the same card
check as an app release, for the cards whose code that Worker ships.

Why: the phone release now judges only cards whose commits change what the phone app ships (apps/mobile and the
workspace packages it depends on; card_check.ship_prefixes). Cards whose code ships only in a Worker (the admin
panel and website = deploy/panel + apps/dashboard, HQ = deploy/hq + apps/hq, the gate, the mail Worker, the clips site) must be judged at THAT
deploy instead, or accuracy drops.

How it runs: each Worker's wrangler.jsonc has "build": {"command": "python ../../scripts/ci/deploy_gate.py <name>"}.
`npx wrangler deploy` runs the build command first and stops when it exits non-zero, so a deploy cannot start
without this check (there is no skip switch). It:
  1. refuses uncommitted edits in the folders the Worker ships or in docs/changes (the upload would not be the
     commit that was checked), and a commit that is not on origin/main (its cards could not be read there);
  2. runs card_check.py --release --deploy <name> --head HEAD --cards-ref origin/main: every card with code in
     this Worker since its last deploy-<name>-* tag (or, before the first one, the last app release) must have
     every gate of its lane before G7 done with evidence, unless its switch is proven off for "web";
  3. on PASS tags HEAD deploy-<name>-<UTC time> and pushes the tag: the next deploy judges only newer commits.
R-1075 (fixlist-per-kind): a panel deploy also reads the admin panel part (kind panel) of docs/qa/fix-me.json on
origin/main: a flaky panel test listed for more than 7 days stops it (fix the test). The phone and iPhone parts
never stop a deploy, and a flaky panel test never stops the app release.
R-1075 (27 Dec 2026): the panel's built files (apps/dashboard/dist) are not in git, so a clean tree says nothing about
them: one evening the new server part went up with the visible part of the day before, live for 3 minutes. The cloud
build now writes dist/build-of.txt (the key of the code it was built from, built_key) and a panel deploy stops when
that key is not the key of the commit that goes up, or when a plain file of apps/dashboard/public is another one.
R-1378 (owner, 28 Dec 2026, question 48): the stamp also lists every built file with its sum (sha256), and the deploy
stops when one file is changed, missing or extra: the files that go up are exactly the files the cloud built.
     (A gate pass means every card up to here was judged, so a deploy that then fails loses nothing.)

Run: python scripts/ci/deploy_gate.py panel|hq|gate|mail|clips      (exit 0 = deploy may go on)
Rehearse: python scripts/ci/deploy_gate.py --rehearse panel [2026-12-30]
     (26 Dec 2026: a night's deploy was stopped by the fix list, because its rehearsal had run only the card check.)
     The same checks as a deploy, all of them even when one fails, judged as of that day (default: now). It writes no
     tag, so it never stands for the real check: no Worker's build command may carry it.
Stamp (ci.yml only, after the panel is built): python scripts/ci/deploy_gate.py --stamp panel
Self-test: python -m unittest discover -s scripts/ci -p 'test_deploy_gate.py'
"""
from __future__ import annotations

import io
import contextlib
import datetime
import hashlib
import json
import os
import re
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE))
import card_check as cc  # noqa: E402

NAMES = ("panel", "hq", "gate", "mail", "clips")


def git(*args: str) -> tuple[int, str]:
    r = subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace")
    return r.returncode, r.stdout.strip()


def tree_problems(dirty: str, on_main: bool, head: str) -> list[str]:
    """PURE. dirty: `git status --porcelain` of the shipped folders and docs/changes."""
    out = []
    if dirty.strip():
        out.append("uncommitted edits in what this deploy uploads or in the cards (commit and push them first):\n  "
                   + "\n  ".join(dirty.strip().splitlines()[:10]))
    if not on_main:
        out.append(f"this checkout ({head[:12]}) is not on origin/main: push it first, so its cards can be read")
    return out


def tag_name(name: str, now: datetime.datetime | None = None) -> str:
    """PURE. deploy-panel-20261206T121500Z (matches card_check.last_deploy_tag)."""
    t = (now or datetime.datetime.now(datetime.timezone.utc)).strftime("%Y%m%dT%H%M%SZ")
    return f"deploy-{name}-{t}"


def is_day(text: str) -> bool:
    """PURE. 2026-12-30, a day that exists."""
    try:
        return datetime.date.fromisoformat(text).isoformat() == text
    except ValueError:
        return False


def fixme_problems(text: str, today: str) -> tuple[list[str], list[str]]:
    """PURE. R-1075: (lines to print, problems that stop the deploy) from the text of docs/qa/fix-me.json: its admin
    panel part (kind panel) only. A list it cannot read stops the deploy (a check that cannot read never passes)."""
    import fix_me
    try:
        data = json.loads(text)
        if not isinstance(data, dict):
            raise ValueError("not a JSON object")
    except ValueError as e:
        return [], [f"could not read docs/qa/fix-me.json on origin/main ({e}): run git fetch and deploy again"]
    shown = [l for l in fix_me.report_lines(data, today, "panel") if not l.startswith("BLOCKS: ")]
    blocks = fix_me.blockers(data, today, "panel")
    if blocks:  # each block is printed once, as a FAIL line; then the way out
        shown.append(fix_me.FIX_STEPS)
    return shown, blocks


DIST = "apps/dashboard/dist"
PUBLIC = "apps/dashboard/public/"
STAMP = "build-of.txt"
GET_BUILD = ("take the build of a green ci.yml run of this commit: move apps/dashboard/dist away, then "
             "gh run download <run id> -n dashboard-dist -D apps/dashboard/dist")


LIBRARIES = ("package.json", "package-lock.json")  # a new version of a library is another build too


def built_key(tree: str, prefixes: list[str]) -> str:
    """PURE. tree: `git ls-tree -r <commit>`. One key for everything the panel is built from and ships with. Tests and
    notes are left out, so a push that changes only them can keep the build of the push before it (ci.yml, inherit)."""
    keep = []
    for line in tree.splitlines():
        info, _, path = line.partition("\t")
        if (path.startswith(tuple(prefixes)) or path in LIBRARIES) and not re.search(r"\.(test|spec)\.|/(tests?|e2e)/|\.md$", path):
            keep.append(info.split()[-1] + " " + path)
    return hashlib.sha256("\n".join(sorted(keep)).encode()).hexdigest()


def built_files(folder: Path) -> dict[str, bytes]:
    """Every file of the built folder but the stamp itself: name (with /) -> bytes."""
    return {n: p.read_bytes() for p in sorted(folder.rglob("*"))
            if p.is_file() and (n := p.relative_to(folder).as_posix()) != STAMP}


def stamp_text(key: str, files: dict[str, bytes]) -> str:
    """PURE. The key on line 1, then one line for each built file: its sum, two spaces, its name."""
    return "\n".join([key, *(f"{hashlib.sha256(files[n]).hexdigest()}  {n}" for n in sorted(files))]) + "\n"


def file_problems(stamp: str, files: dict[str, bytes]) -> list[str]:
    """PURE. R-1378: what is in the folder against the list the cloud wrote."""
    want = {n: s for s, _, n in (line.partition("  ") for line in stamp.splitlines()[1:]) if n}
    if not want:
        return [f"the built panel ({DIST}) does not list its files: {GET_BUILD}"]
    wrong = [f"changed: {n}" for n in sorted(want) if n in files and hashlib.sha256(files[n]).hexdigest() != want[n]]
    wrong += [f"missing: {n}" for n in sorted(want) if n not in files]
    wrong += [f"extra: {n}" for n in sorted(files) if n not in want]
    return [f"{len(wrong)} file(s) in {DIST} are not the ones the cloud built ({', '.join(wrong[:5])}): "
            f"{GET_BUILD}"] if wrong else []


def build_problems(want: str, stamp: str | None, public: dict[str, bytes], dist: dict[str, bytes | None],
                   files: dict[str, bytes]) -> list[str]:
    """PURE. want: built_key of the commit that goes up. stamp: the text of dist/build-of.txt, None when it is not
    there. public: name -> bytes in the commit; dist: name -> bytes in the built folder, None when it is not there.
    files: every file of the built folder."""
    out = []
    if stamp is None:
        out.append(f"the built panel ({DIST}) does not say which code it was built from: {GET_BUILD}")
    else:
        if stamp.partition("\n")[0].strip() != want:
            out.append(f"the built panel ({DIST}) was built from other code than this commit: {GET_BUILD}")
        out += file_problems(stamp, files)
    other = [n for n in sorted(public)
             if dist.get(n) is None or dist[n].replace(b"\r", b"") != public[n].replace(b"\r", b"")]
    if other:
        out.append(f"{len(other)} plain file(s) in {DIST} are not the ones of this commit ({', '.join(other[:5])}): "
                   f"{GET_BUILD}")
    return out


def read_build(head: str, prefixes: list[str]) -> list[str]:
    def data(path: Path) -> bytes | None:
        return path.read_bytes() if path.is_file() else None
    _, tree = git("ls-tree", "-r", head)
    _, names = git("ls-files", "--", PUBLIC)
    names = [n[len(PUBLIC):] for n in names.splitlines()]
    stamp = data(ROOT / DIST / STAMP)
    # The tree is clean here (tree_problems), so the files on disk are the files of the commit.
    return build_problems(built_key(tree, prefixes), None if stamp is None else stamp.decode("utf-8", "replace"),
                          {n: data(ROOT / PUBLIC / n) or b"" for n in names}, {n: data(ROOT / DIST / n) for n in names},
                          built_files(ROOT / DIST))


def _plain(text: str) -> str:
    """One form for quotes and spaces, so that a line of a plan and the same line in the code are equal."""
    for a, b in (("\\'", "'"), ("\u2019", "'"), ("\u201c", '"'), ("\u201d", '"')):
        text = text.replace(a, b)
    return " ".join(text.split())


def news_not_in(tasks: dict[str, str], news: str) -> list[str]:
    """PURE. 27 Dec 2026: four lines of the owners' news were forgotten in two deploys, because nobody read the open
    steps of the plans. For each plan (name -> its tasks.md): the sentences in quotes of each OPEN step that names the
    news file, when they are not in the news. A hint for a person: a plan that is not in this deploy shows here too."""
    have, out = _plain(news), []
    for name in sorted(tasks):
        for step in re.split(r"\n(?=- \[|#|\n)", tasks[name]):
            if step.startswith("- [ ]") and ("ADMIN_NEWS" in step or "whatsNew.ts" in step):
                for line in re.findall(r'"([A-Z\u201c][^"\n]{38,}[.!?])"', step):
                    if _plain(line) not in have:
                        out.append(f"{name}: {line}")
    return out


def main(argv: list[str]) -> int:
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:  # quiet: an old Python prints as before
        pass
    if argv[1:] == ["--stamp", "panel"]:
        if os.environ.get("GITHUB_ACTIONS") != "true":
            print("FAIL: only the cloud build (ci.yml) writes this stamp: a build of the laptop was not tested")
            return 1
        _, head = git("rev-parse", "HEAD")
        prefixes = cc.ship_prefixes("deploy/panel", cc.git_reader(head), cc.git_paths(head))
        if prefixes is None or not (ROOT / DIST / "index.html").is_file():
            print(f"FAIL: no built panel in {DIST}, or deploy/panel/wrangler.jsonc cannot be read")
            return 1
        key = built_key(git("ls-tree", "-r", head)[1], prefixes)
        files = built_files(ROOT / DIST)
        (ROOT / DIST / STAMP).write_bytes(stamp_text(key, files).encode("utf-8"))
        print(f"built panel stamped for {head[:12]}: {key[:16]}, {len(files)} files")
        return 0
    rehearse = len(argv) in (3, 4) and argv[1] == "--rehearse" and argv[2] in NAMES
    day = argv[3] if rehearse and len(argv) == 4 else None
    if not (rehearse or len(argv) == 2 and argv[1] in NAMES) or day is not None and not is_day(day):
        print(f"FAIL: usage: deploy_gate.py {'|'.join(NAMES)}   or: deploy_gate.py --rehearse <name> [YYYY-MM-DD]")
        return 2
    name = argv[2] if rehearse else argv[1]
    failed = 0  # a rehearsal goes on after a problem, so one look shows every one of them
    os.chdir(ROOT)
    _, head = git("rev-parse", "HEAD")
    git("fetch", "-q", "origin", "main")
    prefixes = cc.ship_prefixes(f"deploy/{name}", cc.git_reader(head), cc.git_paths(head))
    if prefixes is None:
        print(f"FAIL: deploy/{name}/wrangler.jsonc is not in {head[:12]}: cannot tell what this deploy ships")
        return 1
    _, dirty = git("status", "--porcelain", "--", *prefixes, "docs/changes")
    on_main = git("merge-base", "--is-ancestor", head, "origin/main")[0] == 0
    problems = tree_problems(dirty, on_main, head)
    for p in problems:
        print(f"FAIL: {p}")
    failed += len(problems)
    if failed and not rehearse:
        return 1
    if name == "panel":
        wrong = read_build(head, prefixes)
        for p in wrong:
            print(f"FAIL: {p}")
        failed += len(wrong)
        if failed and not rehearse:
            return 1
    if name == "panel":  # R-1075: the admin panel part of the fix list (never the phone or iPhone parts)
        import fix_me
        code, text = git("show", "origin/main:docs/qa/fix-me.json")
        shown, blocks = fixme_problems(text if code == 0 else "", day or fix_me.today_ist())
        for line in shown:
            print(line)
        for b in blocks:
            print(f"FAIL: {b}")
        failed += len(blocks)
        if failed and not rehearse:
            return 1
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        rc = cc.main(["--release", "--head", head, "--deploy", name, "--cards-ref", "origin/main"])
    print(buf.getvalue().strip())
    if rc != 0:
        print(f"FAIL: deploy gate for {name} at {head[:12]}: finish the cards above (or prove their switch off for "
              "'web') before this deploy")
        failed += 1
        if not rehearse:
            return 1
    if rehearse and name == "panel":
        plans = {p.parent.name: p.read_text(encoding="utf-8") for p in Path("openspec/changes").glob("*/tasks.md")}
        for line in news_not_in(plans, Path("apps/dashboard/src/crm/logic/whatsNew.ts").read_text(encoding="utf-8")):
            print(f"NEWS NOT IN (is this plan in the deploy?): {line}")
    if rehearse:
        print(f"REHEARSAL {'FAIL' if failed else 'PASS'}: {name} at {head[:12]}, judged as of {day or 'now'}: {failed} "
              "problem(s). No tag was written; the deploy runs the real check itself.")
        return 1 if failed else 0
    tag = tag_name(name)
    if git("tag", tag, head)[0] != 0:
        print(f"WARNING: could not write tag {tag}; the next deploy judges from the older base again (stricter)")
    elif git("push", "-q", "origin", tag)[0] != 0:
        print(f"WARNING: tag {tag} written here but not pushed; push it with: git push origin {tag}")
    print(f"PASS: deploy gate for {name} at {head[:12]} (tag {tag})")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
