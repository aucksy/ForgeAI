#!/usr/bin/env python3
"""One release command (R-1050 E, owner 13 Dec 2026: "Yes, build it": one command; the iPhone goes to TestFlight with
the same command).

    python scripts/release.py 0.85.0 --approval "<his release message, quoted, with its date and time>"        (dry run)
    python scripts/release.py 0.85.0 --approval "..." --go                                                     (real run)

Run it from a clean checkout of main (the release chat's fresh copy of live main). Every step stops the run with
the reason in plain words; the dry run (the default) prints every step and changes nothing (it reads GitHub).

  1. approval: refused unless --approval quotes his "release" message with its date and time (owner rule R-309:
     the script never decides to release; Claude quotes him, the script records the quote in the tag).
  2. cards: card_fill.py writes missing G4 proof from green ci.yml runs (pushed straight to main: cards are
     paperwork), then card_ready.py: every card with code in the release has every gate its lane owes (TF-099, TF-100:
     0.84.0 was refused twice, late, on unfinished cards). An old run number on a card is no stop (owner, 30 Dec
     2026: 0.89.0 waited 40 minutes for 7 numbers after its release check had passed); step 3 is the proof.
  3. phone gate: scripts/ci/phone_gate.py on the release commit with the message the tag will get (read-only, never
     waits). Not a second time when release_preflight.py passed in the last 30 minutes with no known problem and only
     papers came after it (the same check, about 20 minutes on the laptop); release-apk.yml runs it once more after
     the tag anyway. When its list of known problems is not empty, --approval must also hold his line
     Go with known problems <version> [<code of the list>]: "<his words>" (<date time>), or the release stops here,
     before the tag. The check prints the line to copy; the iPhone's list has its own line. The iPhone gate (phone_gate.py --ios) must exist and pass, or there is no TestFlight step this time.
  4. version: <version> is above apps/mobile/app.json and every v* tag; whatsNew.ts holds a <version> entry and
     release_notes_check.py --strict passes; then the "version" line alone is bumped and pushed straight to main
     (docs/LANDING.md: a version-line-only bump may).
  5. tag: annotated v<version> (message: the approval quote) on the bump commit, pushed. The tag starts
     release-apk.yml (gates, build, GitHub release, then play-upload.yml to the Play testing tracks). ios-release.yml
     has no tag trigger, so the iPhone build is started with `gh workflow run ios-release.yml --ref v<version>`.
  6. prints the run links and stops. It never waits for a cloud run.

With --go, right after step 1 it pushes docs/LAND-PAUSED.md ("Release <version>", docs/LANDING.md "Release pause")
straight to main so nothing else lands, and deletes it again after the tag is pushed, or when any step stops.
A push to main that is refused because main moved says "main moved while releasing: run the release again".

Self-test: python -m unittest discover -s scripts/ci -p 'test_release_cmd.py'
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CI = os.path.join(ROOT, "scripts", "ci")
sys.path.insert(0, CI)

APP_JSON = "apps/mobile/app.json"
WHATS_NEW = "apps/mobile/src/lib/whatsNew.ts"
MONTHS = r"(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*"
DATE = re.compile(rf"\b\d{{1,2}}\s+{MONTHS}\.?,?\s+\d{{4}}\b|\b{MONTHS}\.?\s+\d{{1,2}},?\s+\d{{4}}\b|\b\d{{4}}-\d{{2}}-\d{{2}}\b",
                  re.I)
TIME = re.compile(r"\b\d{1,2}[:.]\d{2}\b|\b\d{1,2}\s*(?:am|pm)\b", re.I)
VERSION = re.compile(r"^\d+\.\d+\.\d+$")
VERSION_LINE = re.compile(r'^(\s*"version"\s*:\s*")(\d+\.\d+\.\d+)(")', re.M)


PAUSE_FILE = "docs/LAND-PAUSED.md"
MAIN_MOVED = "main moved while releasing: run the release again"


class Stop(Exception):
    """A step refused: the release stops here. The message is the plain-words reason."""


def push_problem(git_output):
    """PURE. Review G5 (12): the plain reason a push to main failed; never the raw git error for a moved main."""
    if re.search(r"non-fast-forward|fetch first|\[rejected\]|Updates were rejected", git_output or "", re.I):
        return MAIN_MOVED
    last = [ln for ln in (git_output or "").splitlines() if ln.strip()]
    return "could not push to main" + (f" ({last[-1].strip()[:160]})" if last else "")


def approval_problem(quote):
    """PURE. None when the quote can stand as his approval, else why not."""
    q = (quote or "").strip()
    if not q:
        return ("no --approval given. Quote the owner's own message that says \"release\", with its date and time "
                "(owner rule R-309); the script never decides to release by itself")
    if not re.search(r"\brelease\b", q, re.I):
        return "the --approval quote does not contain his word \"release\": quote the message where he said it"
    if not DATE.search(q):
        return "the --approval quote has no date (like 13 Dec 2026): add the day he sent it"
    if not TIME.search(q):
        return "the --approval quote has no time (like 22:40 IST): add the time he sent it"
    return None


def vkey(v):
    return tuple(int(x) for x in re.findall(r"\d+", str(v))[:3])


def bump_text(text, version):
    """PURE. app.json text with only its one "version" value changed. Raises Stop when there is not exactly one."""
    found = VERSION_LINE.findall(text)
    if len(found) != 1:
        raise Stop(f"{APP_JSON} must hold exactly one \"version\" line; it holds {len(found)}")
    return VERSION_LINE.sub(lambda m: m.group(1) + version + m.group(3), text, count=1)


def whats_new_versions(src):
    """PURE. {version: date or ''} of the WHATS_NEW_LOG entries in whatsNew.ts."""
    out = {}
    for m in re.finditer(r"version:\s*'(\d+\.\d+\.\d+)',\s*\n\s*date:\s*'([^']*)'|version:\s*'(\d+\.\d+\.\d+)'", src or ""):
        v = m.group(1) or m.group(3)
        out.setdefault(v, m.group(2) or "")
    return out


# ------------------------------------------------------------------------------------------------ real operations

def sh(*args, check=False, env=None):
    r = subprocess.run(list(args), cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace",
                       env=env)
    if check and r.returncode != 0:
        raise Stop(f"`{' '.join(args[:4])}` failed: {(r.stderr or r.stdout).strip()[-300:]}")
    return r


def git(*args, check=False):
    return sh("git", *args, check=check).stdout.strip()


class Ops:
    """Everything that touches git, GitHub or the files. The tests swap it for a fake."""

    def repo(self):
        import card_ready as cr
        return cr.repo_name()

    def fetch(self):
        sh("git", "fetch", "-q", "--tags", "origin", "main", check=True)

    def checkout_problems(self):
        out = []
        if git("rev-parse", "HEAD") != git("rev-parse", "origin/main"):
            out.append("this checkout is not at origin/main: run it from a fresh copy of live main "
                       "(git checkout --detach origin/main, or pull)")
        if git("status", "--porcelain", "--untracked-files=no"):
            out.append("this checkout has uncommitted changes: commit or drop them first")
        return out

    def head(self):
        return git("rev-parse", "HEAD")

    def fill_cards(self, write):
        import card_fill
        return card_fill.fill("HEAD", write=write)

    def push_main(self):
        r = sh("git", "push", "-q", "origin", "HEAD:main")
        if r.returncode != 0:
            raise Stop(push_problem(r.stderr + r.stdout))
        return git("rev-parse", "HEAD")

    def commit_and_push(self, paths, message):
        sh("git", "add", "--", *paths, check=True)
        sh("git", "commit", "-q", "-m", message, check=True)
        return self.push_main()

    def pause(self, version):
        """docs/LANDING.md "Release pause": docs/LAND-PAUSED.md (one line: the version) straight to main."""
        path = os.path.join(ROOT, PAUSE_FILE)
        with open(path, "w", encoding="utf-8", newline="\n") as f:
            f.write(f"Release {version}\n")
        return self.commit_and_push([PAUSE_FILE], f"Release {version}: pause landing until the tag is pushed "
                                                  f"({PAUSE_FILE}, scripts/release.py)")

    def unpause(self, version):
        """Delete the pause file on main (from main as it is now: never pushes a half-done release commit)."""
        sh("git", "fetch", "-q", "origin", "main", check=True)
        sh("git", "checkout", "-q", "--detach", "-f", "origin/main", check=True)
        if not os.path.exists(os.path.join(ROOT, PAUSE_FILE)):
            return "it was already gone"
        sh("git", "rm", "-q", "--", PAUSE_FILE, check=True)
        sh("git", "commit", "-q", "-m", f"Release {version}: landing open again ({PAUSE_FILE} removed)", check=True)
        return f"removed in {self.push_main()[:12]}"

    def readiness(self, iphone):
        import card_ready
        return card_ready.readiness("HEAD", "HEAD", iphone=iphone, runs=False)

    def _gate_env(self, sha, message):
        import release_preflight as rp
        env = {**os.environ, "GITHUB_TOKEN": rp.token(), "GITHUB_REPOSITORY": self.repo(), "GITHUB_SHA": sha,
               "GITHUB_REF_TYPE": "branch", "GITHUB_REF_NAME": "release-command", "GITHUB_EVENT_NAME": "push",
               "TAG_MESSAGE": message, "SKIP_PHONE_GATE": "false", "CI_WAIT_SECONDS": "0", "PHONE_WAIT_SECONDS": "0", "CI_DISPATCH_REF": ""}
        env.pop("GITHUB_STEP_SUMMARY", None)
        rp.cert_env(env)
        if not env["GITHUB_TOKEN"]:
            raise Stop("no GitHub token (GITHUB_TOKEN or git credential fill): the phone gate cannot read the runs")
        return env

    def phone_gate(self, sha, message):
        r = sh(sys.executable, os.path.join(CI, "phone_gate.py"), env=self._gate_env(sha, message))
        return r.returncode == 0, (r.stdout + r.stderr).strip()

    def fresh_pass(self, sha):
        """The commit release_preflight.py passed on in the last 30 minutes, when only papers came after it; else None."""
        import release_preflight as rp
        was = rp.fresh_stamp()
        if not was or sh("git", "merge-base", "--is-ancestor", was, sha).returncode:
            return None
        r = sh("git", "diff", "--name-only", "--no-renames", was, sha)
        return was if r.returncode == 0 and all(rp.is_paper(p) for p in r.stdout.splitlines()) else None

    def ios_gate_built(self):
        try:
            return "--ios" in open(os.path.join(CI, "phone_gate.py"), encoding="utf-8").read()
        except OSError:
            return False

    def ios_gate(self, sha, message):
        r = sh(sys.executable, os.path.join(CI, "phone_gate.py"), "--ios", env=self._gate_env(sha, message))
        return r.returncode == 0, (r.stdout + r.stderr).strip()

    def read(self, rel):
        with open(os.path.join(ROOT, rel), encoding="utf-8") as f:
            return f.read()

    def write(self, rel, text):
        path = os.path.join(ROOT, rel)
        nl = "\r\n" if b"\r\n" in open(path, "rb").read() else "\n"
        with open(path, "w", encoding="utf-8", newline=nl) as f:
            f.write(text.replace("\r\n", "\n"))

    def tags(self):
        return git("tag", "--list", "v[0-9]*").split()

    def notes_check(self, version):
        r = sh(sys.executable, os.path.join(CI, "release_notes_check.py"), version, WHATS_NEW, "--strict")
        return r.returncode == 0, (r.stdout + r.stderr).strip()

    def tag_and_push(self, version, sha, message):
        sh("git", "tag", "-a", f"v{version}", sha, "-m", message, check=True)
        sh("git", "push", "-q", "origin", f"v{version}", check=True)

    def ios_dispatch(self, version):
        sh("gh", "workflow", "run", "ios-release.yml", "--ref", f"v{version}", check=True)


# ------------------------------------------------------------------------------------------------ the command

def unpause(ops, version, out):
    """Remove the release pause; on any failure say so in plain words (never hides the stop that came first).
    False = no pause left to remove."""
    try:
        out(f"  landing open again: {PAUSE_FILE} {ops.unpause(version)}")
    except Exception as e:  # noqa: BLE001 said in plain words; the owner's step is named
        out(f"  COULD NOT remove {PAUSE_FILE} ({e}): delete it on main by hand, or nothing else lands")
    return False


def tag_message(version, approval):
    """The message of the release tag. His go for the known problems (not_working.GO_LINE) gets a line of its own."""
    words = re.sub(r"\s*(?=Go with known problems \S+ \[)", "\n\n", approval.strip())
    return f"Release {version}\n\nApproval (quoted): {words}"


def gate_lines(log, last):
    """What to show of a phone check: its last lines, and always the whole list of what is not working."""
    got = [ln for ln in log.splitlines() if ln.strip()]
    first = next((i for i, ln in enumerate(got) if ln.startswith("Known problems in this version")), len(got))
    return got[min(first, max(0, len(got) - last)):]


def run(version, approval, go=False, iphone=True, card=None, ops=None, out=print):
    """0 = done (or the dry run found nothing that stops it), 1 = a step stopped it, 2 = refused (approval)."""
    ops = ops or Ops()
    mode = "REAL RUN" if go else "DRY RUN (nothing is changed; add --go for the real run)"
    out(f"Release {version}: {mode}")
    stopped = []

    def stop(step, why):
        if go:
            raise Stop(f"step {step}: {why}")
        stopped.append(f"step {step}: {why}")
        out(f"  WOULD STOP: {why}")

    paused = False
    try:
        out("Step 1. The owner's approval")
        prob = approval_problem(approval)
        if prob:
            out(f"  REFUSED: {prob}")
            return 2
        if not VERSION.match(version or ""):
            out(f"  REFUSED: the version must look like 0.85.0, not {version!r}")
            return 2
        out(f"  his words: \"{approval.strip()}\"")

        ops.fetch()
        for p in ops.checkout_problems():
            stop(1, p)
        sha = ops.head()
        out(f"  release commit (now): {sha[:12]}")
        if go:
            sha = ops.pause(version)
            paused = True
            out(f"  landing paused: {PAUSE_FILE} pushed to main ({sha[:12]}); removed again after the tag or a stop")
        else:
            out(f"  would push {PAUSE_FILE} (\"Release {version}\") to main so nothing else lands; removed after the tag")

        out("Step 2. Cards: fill G4 proof, then check every card is finished")
        ios_built = ops.ios_gate_built()
        if iphone and not ios_built:
            out("  iPhone gate not built yet: blocked (no TestFlight step this run; Android goes on)")
        iphone = iphone and ios_built
        filled = ops.fill_cards(write=go)
        for cid, rid, fsha, last in filled:
            out(f"  {'filled' if go else 'would fill'} {cid} G4: ci.yml run {rid} on {fsha[:12]} "
                f"(card's last code commit {last[:12]})")
        if not filled:
            out("  no empty G4 proof to fill")
        if go and filled:
            ids = sorted({f[0] for f in filled}, key=lambda c: int(re.sub(r"\D", "", c) or 0))
            sha = ops.commit_and_push([f"docs/changes/{c}.json" for c in ids],
                                      f"{', '.join(ids)}: G4 proof from green ci.yml runs (card_fill.py)\n\n"
                                      f"Release {version} card fill (R-1050).")
            out(f"  pushed the filled cards to main: {sha[:12]}")
        r = ops.readiness(iphone)
        for n in r.get("notes", []):
            out(f"  note: {n}")
        if r["ok"]:
            out("  every card in this release has the proof its lane owes")
        else:
            for m in r["missing"]:
                out(f"  MISSING: {m}")
            stop(2, f"{len(r['missing'])} card proof(s) missing (listed above): finish those cards first")
        code_ids = r.get("code_ids") or []

        out(f"Step 3. Phone gate on {sha[:12]} (phone_gate.py, read-only)")
        import phone_gate as pg
        message = tag_message(version, approval)  # the checks read the very message that the tag gets
        was = ops.fresh_pass(sha)
        if was:
            ok, log = True, (f"passed in the last 30 minutes on {was[:12]} (release_preflight.py), only papers since: "
                             "not done twice")
        else:
            ok, log = ops.phone_gate(sha, message)
        for ln in gate_lines(log, 8):
            out(f"  | {ln[:220]}")
        if not ok:
            stop(3, "the phone gate did not pass on the release commit (its lines above say what is missing)")
        if iphone:
            ok, log = ops.ios_gate(sha, message)
            for ln in gate_lines(log, 4):
                out(f"  | iPhone: {ln[:220]}")
            if pg.NO_GO in log:  # both phones read the one tag, so his go must be in it before it is made
                stop(3, "the iPhone list above has known problems and there is no go from him: add the line printed "
                        "above to --approval, or run with --no-iphone")
            if not ok:
                out("  iPhone gate did not pass: no TestFlight step this run")
                iphone = False

        out(f"Step 4. Version {version} and What's new")
        app = ops.read(APP_JSON)
        cur = VERSION_LINE.search(app)
        cur = cur.group(2) if cur else "?"
        last_tag = max((t[1:] for t in ops.tags() if VERSION.match(t[1:])), key=vkey, default="0.0.0")
        if f"v{version}" in ops.tags():
            stop(4, f"tag v{version} already exists: pick the next version")
        elif vkey(version) <= max(vkey(cur), vkey(last_tag)):
            stop(4, f"{version} is not above the app's version {cur} and the last release v{last_tag}")
        wn = whats_new_versions(ops.read(WHATS_NEW))
        if version not in wn:
            stop(4, f"What's new ({WHATS_NEW}) has no {version} entry: write the lines he picked first "
                    "(member-words skill; he picks the top 5), land them, then run this again")
        else:
            out(f"  What's new {version} entry found (date '{wn[version]}')")
            ok, log = ops.notes_check(version)
            if not ok:
                for ln in log.splitlines()[-6:]:
                    out(f"  | {ln[:220]}")
                stop(4, "the What's new lines break the release rules (release_notes_check.py, lines above)")
        new_app = None
        try:
            new_app = bump_text(app, version)
        except Stop as e:
            stop(4, str(e))
        label = card or (code_ids[-1] if code_ids else None)
        if not label:
            stop(4, "no card to name in the version commit: pass --card R-<n> (the release's record card)")
        out(f"  {'bump' if go else 'would bump'} {APP_JSON} {cur} -> {version} (only the \"version\" line), "
            f"commit \"{label or 'R-<card>'}: version {version}\" straight to main")
        if go:
            ops.write(APP_JSON, new_app)
            sha = ops.commit_and_push([APP_JSON], f"{label}: version {version}\n\nRelease {version}. Approval "
                                                  f"(quoted): {approval.strip()}")
            out(f"  pushed {sha[:12]}")

        out(f"Step 5. Tag v{version} and start the builds")
        out(f"  {'tag' if go else 'would tag'} v{version} on {sha[:12] if go else 'the bump commit'} and push it: "
            "starts release-apk.yml (build, GitHub release, Play testing tracks via play-upload.yml)")
        if go:
            ops.tag_and_push(version, sha, message)
            paused = unpause(ops, version, out)
        if iphone:
            out(f"  {'start' if go else 'would start'} ios-release.yml on v{version} (TestFlight)")
            if go:
                ops.ios_dispatch(version)
        else:
            out("  no TestFlight step this run (iPhone gate missing, failed, or --no-iphone)")

        out("Step 6. Run links (this command never waits; a plain script or a fresh helper reads them)")
        repo = ops.repo()
        out(f"  Android build and Play: https://github.com/{repo}/actions/workflows/release-apk.yml?query=branch%3Av{version}")
        if iphone:
            out(f"  iPhone TestFlight: https://github.com/{repo}/actions/workflows/ios-release.yml?query=branch%3Av{version}")
        out(f"  Release page: https://github.com/{repo}/releases/tag/v{version}")
    except Stop as e:
        out(f"STOPPED at {e}")
        return 1
    finally:
        if paused:
            unpause(ops, version, out)
    if stopped:
        out(f"Dry run: a real run would stop at {stopped[0]}" + (f" (and {len(stopped) - 1} more)" if len(stopped) > 1 else ""))
        return 1
    out("Done." if go else "Dry run: nothing would stop the release.")
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description="R-1050: one release command (dry run unless --go)")
    ap.add_argument("version", help="the new version, like 0.85.0")
    ap.add_argument("--approval", default="", help="the owner's release message, quoted, with its date and time")
    ap.add_argument("--go", action="store_true", help="the real run (default: dry run)")
    ap.add_argument("--no-iphone", action="store_true", help="Android only: no TestFlight step")
    ap.add_argument("--card", help="the card the version commit names (default: the newest card in the release)")
    a = ap.parse_args(argv)
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:  # quiet: an old Python prints as before
        pass
    return run(a.version, a.approval, go=a.go, iphone=not a.no_iphone, card=a.card)


if __name__ == "__main__":
    sys.exit(main())
