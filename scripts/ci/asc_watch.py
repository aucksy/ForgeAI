#!/usr/bin/env python3
"""R-1275: the checks around an Apple Watch test build, which only the owner may get.

  first --mode try|upload --number N
      before a Mac starts. Six checks: may this build go, can it harm the normal iPhone app, can it reach another tester.
      upload: the first "no" or "not known" stops the run. try: each one is a warning. Then the app name of the watch app
      is made in the Apple account when it is missing.
  after --number N --upload <result of the Mac job> --notes FILE
      waits until Apple has read the build, looks for Apple's mark "internal only" (no mark = the build is switched off),
      and gives the build to one group with only him in it.

The repository is public, so its logs are too. The owner's address comes only from the secret TESTFLIGHT_EMAIL, and run()
takes each address out of every line and every error.
Env: ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_PATH, TESTFLIGHT_EMAIL; `first` also GITHUB_TOKEN, GITHUB_REPOSITORY.
Plan: openspec/changes/apple-watch-first-test-build, design 3.
"""
import argparse
import http.client
import itertools
import json
import os
import re
import subprocess
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import asc_beta as ab  # noqa: E402
import phone_gate as pg  # noqa: E402
import watch_app_stays as was  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
APP = "6836681097"
WATCH_ID = "com.mettleup.app.watchkitapp"
APP_ID_NAME = "MettleUp Watch"
GROUP = "Apple Watch test"
MARK = "INTERNAL_ONLY"
APP_FILES = ("--", "apps/mobile", "packages", "package.json", "package-lock.json",
             ":!apps/mobile/targets/watch-pictures")
NO_MATCH = "does not match: the Apple Account of TestFlight on his iPhone is no user of the Apple team"
ADDRESS = re.compile(r"""[^\s"'<>()\[\]{},;:=&/?@]+(?:@|%(?:25)*40|\\u0040)[\w-]+(?:\.[\w-]+)+""", re.I)


class Stop(Exception):
    """The answer is no."""


class NotKnown(Exception):
    """There is no answer."""


# ---- nothing with an address leaves this script

def scrub(text):
    """PURE but for the secret. The text with "(email)" for each address."""
    secret = os.environ.get("TESTFLIGHT_EMAIL", "").strip()
    if secret:
        text = re.sub(re.escape(secret), "(email)", text, flags=re.I)
    return ADDRESS.sub("(email)", text)


class Cleaner:
    """A writer that gives on whole lines only, so an address in two pieces is found too."""

    def __init__(self, to):
        self.to, self.rest = to, ""

    def write(self, text):
        *lines, self.rest = (self.rest + text).split("\n")
        for line in lines:
            self.to.write(scrub(line) + "\n")
        return len(text)

    def flush(self):
        self.to.flush()

    def end(self):
        self.to.write(scrub(self.rest))
        self.rest = ""
        self.to.flush()


def summary(line):
    path = os.environ.get("GITHUB_STEP_SUMMARY")
    if path:
        with open(path, "a", encoding="utf-8") as f:
            f.write(scrub(line) + "\n")


def words(e):
    """An error as one text, without the mark of GitHub in front."""
    text = str(e) if isinstance(e, (Stop, NotKnown, SystemExit)) else f"{type(e).__name__}: {e}"
    return " ".join(text.replace("::error::", "").split())


def run(argv):
    """main() with a clean log, whatever goes wrong. No traceback leaves the job."""
    old = sys.stdout, sys.stderr
    sys.stdout, sys.stderr = out, err = Cleaner(old[0]), Cleaner(old[1])
    try:
        return main(argv)
    except SystemExit as e:
        if isinstance(e.code, int):  # argparse has said it already
            return e.code
        print(f"::error::{words(e)}")
    except Exception as e:
        print(f"::error::{words(e)}")
    finally:
        out.end()
        err.end()
        sys.stdout, sys.stderr = old
    return 1


# ---- reads, tries and writes

def wait(seconds):
    time.sleep(seconds)


def refused(e):
    """Is this error an answer (a 4xx but 429)? asc_beta.call hides the code in the error that it came from."""
    code = getattr(e.__context__ if isinstance(e, SystemExit) else e, "code", None)
    return isinstance(code, int) and code < 500 and code != 429


FAULTS = (SystemExit, OSError, http.client.HTTPException, ValueError)


def ask(read, what):
    """read(), three times at most with 10 seconds between. NotKnown after the third."""
    for n in (1, 2, 3):
        try:
            return read()
        except FAULTS as e:
            if refused(e):
                raise
        if n < 3:
            wait(10)
    raise NotKnown(f"not known: {what}")


def apple(path, what, params=None):
    """(rows, included) of a list at Apple, to its final page."""
    rows, included = [], []
    params = {**(params or {}), "limit": "200"}
    while path:
        res = ask(lambda: ab.call("GET", path, params=params), what)
        rows += res.get("data") or []
        included += res.get("included") or []
        path, params = (res.get("links") or {}).get("next"), None  # the link has the parameters in it
    return rows, included


def github(rows, what):
    """The rows of watch_app_stays.pages, one by one. phone_gate.api has tried each page three times."""
    try:
        yield from rows
    except (OSError, http.client.HTTPException, ValueError, KeyError) as e:
        raise NotKnown(f"not known: {what} ({type(e).__name__})")


def make(path, body, there):
    """One POST, never sent again blindly: after an error it counts only if the thing is there. -> what there() finds."""
    try:
        ab.call("POST", path, body)
    except FAULTS:
        found = there()
        if found:
            return found
        raise
    return until(there)


def until(there):
    """there(), read again for up to 20 seconds: Apple's lists can be a little behind."""
    for n in (1, 2, 3):
        found = there()
        if found or n == 3:
            return found
        wait(10)


def git(*args, fetch=True):
    """(exit code, output). fetch=False: a commit that is not in the clone is not looked for at GitHub."""
    env = None if fetch else {**os.environ, "GIT_NO_LAZY_FETCH": "1"}
    done = subprocess.run(["git", *args], cwd=ROOT, env=env, capture_output=True, text=True, encoding="utf-8")
    return done.returncode, done.stdout.strip()


def git_yes(*args):
    """The answer of a git question that ends with 0 or 1."""
    code, _ = git(*args)
    if code not in (0, 1):
        raise NotKnown(f"not known: git {args[0]} ended with {code}")
    return code == 0


def in_clone(sha):
    return git("rev-parse", "--verify", "--quiet", sha + "^{commit}", fetch=False)[0] == 0


def no_app_file(*commits):
    """Do these commits differ in no file of the app?"""
    code, out = git("diff", "--no-renames", "--name-only", *commits, *APP_FILES)
    if code:
        raise NotKnown(f"not known: git diff ended with {code}")
    return not out


def attributes(row):
    return row.get("attributes") or {}


def version_here():
    with open(os.path.join(ROOT, "apps", "mobile", "app.json"), encoding="utf-8") as f:
        return json.load(f)["expo"]["version"]


def him():
    email = os.environ.get("TESTFLIGHT_EMAIL", "").strip().lower()
    if not email:
        raise Stop(NO_MATCH + " (the secret TESTFLIGHT_EMAIL is empty)")
    return email


# ---- pure

def parts(version):
    """"0.87.0" -> (0, 87): compared as whole numbers, and 57.0 is 57."""
    numbers = [int(p) for p in str(version).split(".")]
    while numbers and numbers[-1] == 0:
        numbers.pop()
    return tuple(numbers)


def number_problems(mine, x, builds, watch_numbers):
    """PURE. mine = our build number, x = our version, builds = [{"x", "number", "state", "mark"}] of Apple,
    watch_numbers = the run numbers of the watch builds. -> why this build may not go."""
    normal = [b for b in builds if b["state"] == "VALID" and b["mark"] != MARK
              and parts(b["number"]) not in {parts(n) for n in watch_numbers}]
    bad = []
    if not any(parts(b["x"]) == parts(x) for b in normal):
        bad.append(f"Apple has no normal iPhone build of {x} yet. Send that one first.")
    higher = [b["x"] for b in normal if parts(b["x"]) > parts(x)]
    if higher:
        bad.append(f"Apple has {max(higher, key=parts)} already, this commit is {x}.")
    same = [b["number"] for b in builds if parts(b["x"]) == parts(x) and parts(b["number"]) >= parts(mine)]
    if same:
        bad.append(f"Build number {mine} is not higher than {max(same, key=parts)}.")
    return bad


def tested(runs, same):
    """PURE. The newest green run whose commit has the same app files, or None."""
    return next((r for r in runs if r.get("conclusion") == "success" and same(r)), None)


def talked(run, jobs):
    """PURE. apple-watch.yml: `kit` and `pair` are green, and `watch` too, or its app came from an earlier run."""
    ends = {}
    for j in sorted(jobs, key=lambda j: j.get("run_attempt") or 1):
        ends[j["name"].split(" ")[0]] = j.get("conclusion")
    from_before = "[app-from " in ((run.get("head_commit") or {}).get("message") or "")
    return (ends.get("kit") == ends.get("pair") == "success"
            and (ends.get("watch") == "success" or ends.get("watch") == "skipped" and from_before))


def others(testers, email):
    """PURE. How many testers are not him. One without an address counts."""
    return sum((attributes(t).get("email") or "").strip().lower() != email for t in testers)


def one_tester(records):
    """PURE. The one record, None for none. Stop for more."""
    if len(records) > 1:
        raise Stop(f"{len(records)} tester records for one address")
    return records[0] if records else None


def is_marked(build):
    """PURE. Has Apple marked the build "internal only"? No answer is a no."""
    return attributes(build).get("buildAudienceType") == MARK


def exact_id(rows):
    """PURE. Apple's filter also finds longer names. The row of exactly our app name, or None."""
    return next((r for r in rows if attributes(r).get("identifier") == WATCH_ID), None)


def group_ok(group, testers, email):
    """PURE. What is wrong with our group, or ""."""
    a = attributes(group)
    if not a.get("isInternalGroup"):
        return f'The group "{GROUP}" is not internal.'
    if a.get("hasAccessToAllBuilds") is not False:
        return f'The group "{GROUP}" gets each new build by itself.'
    if len(testers) != 1 or others(testers, email):
        return f'The group "{GROUP}" must hold only him. It has {len(testers)} testers.'
    return ""


# ---- first

def real_pages():
    if not os.path.isfile(os.path.join(ROOT, "apps", "mobile", "targets", "watch", "WatchRoot.swift")):
        raise Stop("This commit has no Apple Watch pages (R-1167).")


def main_is_inside():
    if not git_yes("merge-base", "--is-ancestor", "origin/main", "HEAD") and not no_app_file("HEAD...origin/main"):
        raise Stop("Join the newest main first.")


def uploads():
    return github(was.pages(f"/repos/{pg.REPO}/actions/workflows/{was.WORKFLOW}/runs", "workflow_runs"),
                  "the runs of " + was.WORKFLOW)


def his_app_is_inside():
    out = next((r["head_sha"] for r in uploads() if r.get("conclusion") == "success" and not was.is_watch(r)), None)
    if not out:
        raise NotKnown(f"not known: which iPhone app is out (no green normal run of {was.WORKFLOW})")
    if not in_clone(out):
        git("fetch", "--quiet", "origin", out)
    if not git_yes("merge-base", "--is-ancestor", out, "HEAD"):
        raise Stop(f"This commit does not hold {out[:9]}, the iPhone app that is out. An older app must not open the "
                   "workouts that a newer app has saved.")


def is_tested():
    head, known = git("rev-parse", "HEAD")[1], {}

    def same(sha):
        if sha not in known:
            known[sha] = sha == head or in_clone(sha) and no_app_file(sha, "HEAD")
        return known[sha]

    def jobs(r):
        return list(github(was.pages(f"/repos/{pg.REPO}/actions/runs/{r['id']}/jobs?filter=all", "jobs"),
                           "the jobs of apple-watch.yml"))
    needs = {"ci.yml": lambda r: same(r["head_sha"]),
             "apple-watch.yml": lambda r: same(r["head_sha"]) and talked(r, jobs(r)),
             "ios.yml": lambda r: (r.get("display_title") or "").startswith("iPhone build (simulator)")
             and same(r["head_sha"])}
    for file, good in needs.items():
        runs = github(was.pages(f"/repos/{pg.REPO}/actions/workflows/{file}/runs", "workflow_runs"), "the runs of " + file)
        found = tested(itertools.islice(runs, 300), good)
        if not found:
            raise Stop(f"No green run of {file} for these app files.")
        print(f"{file}: run {found['id']} is green for these app files.")


def number_is_good(number):
    rows, included = apple("/builds", "the builds at Apple", {"filter[app]": APP, "include": "preReleaseVersion"})
    versions = {i["id"]: attributes(i).get("version") for i in included if i.get("type") == "preReleaseVersions"}
    builds = []
    for row in rows:
        a = attributes(row)
        x = versions[row["relationships"]["preReleaseVersion"]["data"]["id"]]
        builds.append({"x": x, "number": a["version"], "state": a.get("processingState"), "mark": a.get("buildAudienceType")})
    runs = list(uploads())
    bad = number_problems(number, version_here(), builds, [r["run_number"] for r in runs if was.is_watch(r)])
    if any(r.get("status") != "completed" and not was.is_watch(r) for r in runs):
        bad.append("A normal upload is on its way. Start again when it has ended.")
    if bad:
        raise Stop(" ".join(bad))


def groups_of_app():
    return apple("/betaGroups", "the groups of testers", {"filter[app]": APP})[0]


def testers_of(group):
    return apple(f"/betaGroups/{group['id']}/betaTesters", "the testers of a group")[0]


def takes_all(group):
    a = attributes(group)
    return bool(a.get("isInternalGroup") and a.get("hasAccessToAllBuilds"))


def only_him():
    email = him()
    users = apple("/users", "the users of the Apple team")[0]
    if not any((attributes(u).get("username") or "").strip().lower() == email for u in users):
        raise Stop(NO_MATCH)
    print("His Apple Account matches a user of the Apple team.")
    for g in groups_of_app():
        count = others(testers_of(g), email) if takes_all(g) else 0
        if count:
            raise Stop(f'The group "{attributes(g).get("name")}" gets each new build by itself and has {count} other '
                       "testers.")


def app_name():
    def there():
        return exact_id(apple("/bundleIds", "the app names", {"filter[identifier]": WATCH_ID})[0])
    if there():
        print("The app name is there.")
        return
    if not make("/bundleIds", {"data": {"type": "bundleIds", "attributes": {
            "identifier": WATCH_ID, "name": APP_ID_NAME, "platform": "IOS"}}}, there):
        raise Stop(f"Apple took the app name {WATCH_ID}, but does not show it. Start a new run, not a re-run.")
    print("The app name was made.")


def first(mode, number):
    checks = (real_pages, main_is_inside, his_app_is_inside, is_tested, lambda: number_is_good(number), only_him)
    for n, check in enumerate(checks, 1):
        try:
            check()
            print(f"Check {n} of {len(checks)}: good.")
        except (Exception, SystemExit) as e:
            if mode == "upload":
                raise
            print(f"::warning::{words(e)}")
    app_name()


# ---- after

def the_build(x, number, sent):
    """The build when Apple has read it; None when there is nothing to do. Asks each minute."""
    for minute in range(46):
        rows = apple("/builds", "the build at Apple", {"filter[app]": APP, "filter[preReleaseVersion.version]": x,
                                                       "filter[version]": number})[0]
        build = next((b for b in rows if attributes(b).get("version") == number), None)
        a = attributes(build or {})
        if a.get("expired"):
            print(f"Build {number} is switched off.")
            return None
        if a.get("processingState") == "VALID":
            return build
        if a.get("processingState") in ("FAILED", "INVALID"):
            raise Stop("Apple refused the build. The reason is in Apple's mail to the account.")
        if not build and not sent and minute >= 10:
            print("Nothing was sent.")
            return None
        if minute < 45:
            print(f"Minute {minute}: the build is {a.get('processingState') or 'not there yet'}.")
            wait(60)
    raise Stop("Apple still reads the build. Start only this job again.")


def switch_off(build, why, then=""):
    """Nobody may install the build. Always ends red; it says "switched off" only when Apple says so."""
    path = f"/builds/{build['id']}"
    try:
        ask(lambda: ab.call("PATCH", path, {"data": {"type": "builds", "id": build["id"], "attributes": {"expired": True}}}),
            "whether the build is switched off")
        off = until(lambda: attributes(ask(lambda: ab.call("GET", path), "the build").get("data") or {}).get("expired"))
    except (*FAULTS, NotKnown) as e:
        print(f"Apple's answer: {words(e)}")
        off = False
    if off is True:
        raise Stop(f"{why} It is switched off, nobody can install it.{then}")
    raise Stop(f"{why} It could NOT be switched off. Do it now in App Store Connect, TestFlight: open the build and choose "
               f'"Expire Build".{then}')


def our_group(email):
    """The group with only him in it; made when it is missing."""
    def there():
        return next((g for g in groups_of_app()
                     if attributes(g).get("name") == GROUP and attributes(g).get("isInternalGroup")), None)
    group = there() or make("/betaGroups", {"data": {
        "type": "betaGroups", "attributes": {"name": GROUP, "isInternalGroup": True, "hasAccessToAllBuilds": False},
        "relationships": {"app": {"data": {"type": "apps", "id": APP}}}}}, there)
    if not group:
        raise Stop(f'Apple took the group "{GROUP}", but does not show it. Start only this job again.')
    if takes_all(group):  # before he is added: it would get each normal build too
        raise Stop(group_ok(group, [], email))

    def he_is_in():
        testers = testers_of(group)
        return len(testers) > others(testers, email)
    if not he_is_in():
        add_him(group, email, he_is_in)
    bad = group_ok(group, testers_of(group), email)
    if bad:
        raise Stop(bad)
    return group


def add_him(group, email, he_is_in):
    def records(**more):
        rows = apple("/betaTesters", "his tester record", {"filter[email]": email, **more})[0]
        return [r for r in rows if (attributes(r).get("email") or "").strip().lower() == email]
    found = records()
    if len(found) > 1:
        found = records(**{"filter[apps]": APP}) or found
    tester = one_tester(found)
    if tester:
        make(f"/betaGroups/{group['id']}/relationships/betaTesters",
             {"data": [{"type": "betaTesters", "id": tester["id"]}]}, he_is_in)
    else:
        make("/betaTesters", {"data": {
            "type": "betaTesters", "attributes": {"email": email},
            "relationships": {"betaGroups": {"data": [{"type": "betaGroups", "id": group["id"]}]}}}}, he_is_in)


def holds(group, build):
    rows = apple(f"/betaGroups/{group['id']}/relationships/builds", "the builds of a group")[0]
    return any(r["id"] == build["id"] for r in rows)


def after(number, sent, notes):
    x = version_here()
    build = the_build(x, number, sent)
    if not build:
        return
    if not is_marked(build):
        switch_off(build, "Apple did not mark the build as internal only.",
                   " No new watch upload before the export options are repaired.")
    email = him()
    with open(notes, encoding="utf-8") as f:
        text = ab.read_notes(f.read())
    ask(lambda: ab.set_notes(build["id"], text, APP), "the text for TestFlight")  # it reads first, so again is safe
    group = our_group(email)
    if not holds(group, build):
        make(f"/betaGroups/{group['id']}/relationships/builds", {"data": [{"type": "builds", "id": build["id"]}]},
             lambda: holds(group, build))
    names = []
    for g in groups_of_app():
        if holds(g, build) or takes_all(g):
            name, count = attributes(g).get("name"), others(testers_of(g), email)
            if count:
                switch_off(build, f'The group "{name}" has the build and {count} other testers.')
            names.append(name)
    if GROUP not in names:
        raise Stop(f'The group "{GROUP}" does not hold the build. Start only this job again.')
    line = f"RESULT: {x} ({number}): {MARK}; groups with it: {', '.join(names)}; other testers: 0"
    print(line)
    summary(line)


def main(argv):
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="what", required=True)
    f = sub.add_parser("first")
    f.add_argument("--mode", choices=("try", "upload"), required=True)
    f.add_argument("--number", type=int, required=True)
    a = sub.add_parser("after")
    a.add_argument("--number", type=int, required=True)
    a.add_argument("--upload", required=True)
    a.add_argument("--notes", required=True)
    a = ap.parse_args(argv)
    if a.what == "first":
        first(a.mode, a.number)
    else:
        after(str(a.number), a.upload == "success", a.notes)
    return 0


if __name__ == "__main__":
    sys.exit(run(sys.argv[1:]))
