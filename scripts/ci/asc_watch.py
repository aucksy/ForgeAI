#!/usr/bin/env python3
"""R-1275: the checks around an Apple Watch test build, which only the owner may get.

  first --mode try|upload --number N
      before a Mac starts. Six checks: may this build go, can it harm the normal iPhone app, can it reach another tester.
      upload: the first "no" or "not known" stops the run. try: each one is a warning. Then, in both, a stop when the app id
      of the iPhone app has not each right that the app asks for: the export would change it. Then the app name of the watch
      app is made in the Apple account when it is missing.
  mark --number N --upload <end of the upload step>
      waits until Apple has read the build and looks for Apple's mark "internal only" (no mark = the build is switched off).
      The beta review of the normal app waits for this one (watch_app_stays.py --settled). Gives `give=yes` or `give=no`.
  give --number N --notes FILE
      looks who has the build, gives it to one group with only him in it, and looks again.

The repository is public, so its logs are too. The owner's address comes only from the secret TESTFLIGHT_EMAIL, and run()
takes each address out of every line and every error.
Env: ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_PATH, GITHUB_TOKEN, GITHUB_REPOSITORY; `first` and `give` also TESTFLIGHT_EMAIL.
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
import watch_archive as wa  # noqa: E402
import watch_app_stays as was  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
APP = "6836681097"
PHONE_ID = "com.mettleup.app"
WATCH_ID = "com.mettleup.app.watchkitapp"
APP_ID_NAME = "MettleUp Watch"
GROUP = "Apple Watch test"
MARK = "INTERNAL_ONLY"
APP_FILES = ("--", "apps/mobile", "packages", "package.json", "package-lock.json",
             ":!apps/mobile/targets/watch-pictures")
NO_MATCH = "does not match: the Apple Account of TestFlight on his iPhone is no user of the Apple team"
NAME_AT = r"""[^\s"'<>()\[\]{},;:=&/?@]+(?:@|%(?:25)*40|\\u0040)"""
# The second half: an address that was cut at the end of the text. "checkout@v4" is none.
ADDRESS = re.compile(NAME_AT + r"(?:[\w-]+(?:\.[\w-]+)+|(?!v\d)[\w.-]*$)", re.I)


REFUSED = ("FAILED", "INVALID")


class Stop(Exception):
    """The answer is no."""


class SwitchedOff(Stop):
    """The answer is no, and nobody can install the build."""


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
    except BaseException as e:  # also a cancel of the job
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


def apple(path, what, params=None, limit=True):
    """(rows, included) of a list at Apple, to its final page. limit=False: for a list that may take no such parameter."""
    rows, included = [], []
    params = {**(params or {}), **({"limit": "200"} if limit else {})}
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


def app_json():
    with open(os.path.join(ROOT, "apps", "mobile", "app.json"), encoding="utf-8") as f:
        return json.load(f)


def version_here():
    return app_json()["expo"]["version"]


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


def normal_builds(builds, watch_numbers):
    """PURE. The builds that Apple has read and that are no watch builds."""
    watch = {parts(n) for n in watch_numbers}
    return [b for b in builds if b["state"] == "VALID" and b["mark"] != MARK and parts(b["number"]) not in watch]


def number_problems(mine, x, builds, watch_numbers):
    """PURE. mine = our build number, x = our version, builds = builds_at_apple(), watch_numbers = the run numbers of the
    watch builds. -> why this build may not go."""
    normal = normal_builds(builds, watch_numbers)
    watch = {parts(n) for n in watch_numbers}
    bad = [f'The Apple Watch test build {b["number"]} is on and has no mark "internal only". Switch it off first: App Store '
           'Connect, TestFlight, open the build, "Expire Build".'
           for b in builds if parts(b["number"]) in watch and b["mark"] != MARK and not b["expired"]
           and b["state"] not in REFUSED]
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


def exact_id(rows, app_id):
    """PURE. Apple's filter also finds longer names. The row of exactly this app name, or None."""
    return next((r for r in rows if attributes(r).get("identifier") == app_id), None)


def needed_rights(app):
    """PURE. app = app.json. {the word in Apple's list of capabilities: its name on Apple's pages} for each right that the
    iPhone app asks for. NotKnown for a right that this list does not know."""
    expo = app["expo"]
    ios = expo.get("ios") or {}
    plugins = [p[0] if isinstance(p, list) else p for p in expo.get("plugins") or []]
    need = {}
    if ios.get("usesAppleSignIn") or "expo-apple-authentication" in plugins:
        need["APPLE_ID_AUTH"] = "Sign in with Apple"
    if ios.get("associatedDomains"):
        need["ASSOCIATED_DOMAINS"] = "Associated Domains"
    if wa.has_push(app):
        need["PUSH_NOTIFICATIONS"] = "Push Notifications"
    known = {"com.apple.developer.applesignin": ("APPLE_ID_AUTH", "Sign in with Apple"),
             "com.apple.developer.associated-domains": ("ASSOCIATED_DOMAINS", "Associated Domains"),
             "com.apple.developer.usernotifications.time-sensitive": ("TIMESENSITIVE", "Time Sensitive Notifications"),
             "aps-environment": ("PUSH_NOTIFICATIONS", "Push Notifications")}
    for name, value in (ios.get("entitlements") or {}).items():
        if name not in known:
            raise NotKnown(f"not known: which capability at Apple belongs to {name} of app.json (asc_watch.py, needed_rights)")
        if value:
            need[known[name][0]] = known[name][1]
    return need


def missing_rights(need, has):
    """PURE. The names in `need` for which Apple gives no capability. Underlines do not count: no page of Apple lists the
    exact word for the time sensitive notifications."""
    has = [h.replace("_", "") for h in has]
    return [name for word, name in need.items() if not any(word.replace("_", "") in h for h in has)]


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
    # The beta review runs from main: with the old scripts there it would take a watch build for the outside testers.
    for path, word in (("scripts/ci/asc_beta.py", MARK), (".github/workflows/ios-beta-review.yml", "--settled")):
        code, text = git("show", f"origin/main:{path}")
        if code:
            raise NotKnown(f"not known: {path} on main (git show ended with {code})")
        if word not in text:
            raise Stop(f"Land part A of R-1275 first: {path} on main does not know Apple Watch test builds yet.")


def uploads():
    return github(was.runs(), "the runs of " + was.WORKFLOW)


def builds_at_apple():
    """[{"x": version, "number", "state", "mark", "expired"}] of each iPhone build that Apple has."""
    rows, included = apple("/builds", "the builds at Apple", {"filter[app]": APP, "include": "preReleaseVersion"})
    versions = {i["id"]: attributes(i).get("version") for i in included if i.get("type") == "preReleaseVersions"}
    return [{"x": versions[row["relationships"]["preReleaseVersion"]["data"]["id"]], "number": a["version"],
             "state": a.get("processingState"), "mark": a.get("buildAudienceType"), "expired": a.get("expired")}
            for row, a in ((row, attributes(row)) for row in rows)]


def his_app_is_inside():
    """The newest build at Apple counts, also when its run went red after the upload. The builds from before R-1275 all have
    the number 1; for them, and for a build that Apple still reads, the newest green run counts."""
    runs = list(uploads())
    normal = [r for r in runs if not was.is_watch(r)]
    numbers = [parts(b["number"]) for b in normal_builds(builds_at_apple(),
                                                         [r["run_number"] for r in runs if was.is_watch(r)])]
    top = max((n[0] for n in numbers if len(n) == 1 and n[0] > 1), default=0)
    out = [r["head_sha"] for r in normal if top and r["run_number"] == top]
    if top and not out:
        raise NotKnown(f"not known: from which commit the iPhone build {top} comes (no run {top} of {was.WORKFLOW})")
    green = next((r for r in normal if r.get("conclusion") == "success"), None)
    if green and green["run_number"] > top:
        out.append(green["head_sha"])
    if not out:
        raise NotKnown(f"not known: which iPhone app is out (no green normal run of {was.WORKFLOW})")
    for sha in out:
        if not in_clone(sha):
            git("fetch", "--quiet", "origin", sha)
        if not git_yes("merge-base", "--is-ancestor", sha, "HEAD"):
            raise Stop(f"This commit does not hold {sha[:9]}, the iPhone app that is out. An older app must not open the "
                       "workouts that a newer app has saved.")


def is_tested():
    head, known = git("rev-parse", "HEAD")[1], {}

    def same(sha):
        if sha not in known:
            known[sha] = sha == head or in_clone(sha) and no_app_file(sha, "HEAD")
        return known[sha]

    def jobs(r):
        return github(was.jobs_of(r["id"]), "the jobs of apple-watch.yml")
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
    builds = builds_at_apple()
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
    """Does an internal group get each new build by itself? When Apple does not say it: yes."""
    a = attributes(group)
    return bool(a.get("isInternalGroup")) and a.get("hasAccessToAllBuilds") is not False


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


def app_id(name):
    return exact_id(apple("/bundleIds", "the app names", {"filter[identifier]": name})[0], name)


def rights_are_there():
    """The export of the Mac may switch a missing right on in the app id of the live iPhone app. Nothing may do that unseen,
    so this one also stops a try."""
    need = needed_rights(app_json())
    what = f"not known: what {PHONE_ID} may do at Apple, and the export could change it."
    try:
        phone = app_id(PHONE_ID)
        rows = phone and apple(f"/bundleIds/{phone['id']}/bundleIdCapabilities", "its capabilities", limit=False)[0]
    except (*FAULTS, NotKnown) as e:
        raise NotKnown(f"{what} {words(e)}")
    if not phone:
        raise NotKnown(f"{what} Apple shows no such app id.")
    has = sorted(attributes(r).get("capabilityType") or "?" for r in rows)
    print(f"{PHONE_ID} has at Apple: {', '.join(has) or 'nothing'}.")
    gone = missing_rights(need, has)
    if gone:
        raise Stop(f"{PHONE_ID} does not have at Apple: {', '.join(gone)}. The app asks for it, and the export could switch "
                   f"it on in the app id of the live iPhone app. Apple gives: {', '.join(has) or 'nothing'}")


def app_name():
    def there():
        return app_id(WATCH_ID)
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
    rights_are_there()
    app_name()


# ---- mark and give

def find(number):
    rows = apple("/builds", "the build at Apple", {
        "filter[app]": APP, "filter[preReleaseVersion.version]": version_here(), "filter[version]": number})[0]
    return next((b for b in rows if attributes(b).get("version") == number), None)


def tell(line):
    print(line)
    summary(line.replace("::warning::", ""))


def the_build(number, upload):
    """The build when Apple has read it; None when there is nothing to give. Asks each minute.
    upload = the end of the upload step at GitHub. In a second start of the run "skipped" proves nothing: the first start
    may have sent the build."""
    if upload == "skipped" and os.environ.get("GITHUB_RUN_ATTEMPT", "1") == "1":
        print("Nothing was sent.")
        return None
    for minute in range(46):
        build = find(number)
        a = attributes(build or {})
        if a.get("expired"):
            print(f"Build {number} is switched off.")
            return None
        if a.get("processingState") == "VALID":
            return build
        if a.get("processingState") in REFUSED:
            tell(f"::warning::Apple refused build {number}, so nobody can install it. The reason is in Apple's mail to the "
                 "account.")
            return None
        if minute < 45:
            print(f"Minute {minute}: the build is {a.get('processingState') or 'not there yet'}.")
            wait(60)
    if not build and upload != "success":
        tell(f"::warning::Apple shows no build {number} after 45 minutes, and its upload was not green, so it was most likely "
             "not sent. If it shows up later: the beta review passes over it, and the next Apple Watch upload stops at it.")
        return None
    raise Stop("Apple still reads the build.")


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
        raise SwitchedOff(f"{why} It is switched off, nobody can install it.{then}")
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
        raise Stop(f'Apple took the group "{GROUP}", but does not show it.')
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


def who_has(build, email):
    """The names of the groups that have the build or get it by themselves. One with another tester: switched off, red."""
    names = []
    for g in groups_of_app():
        if holds(g, build) or takes_all(g):
            name, count = attributes(g).get("name"), others(testers_of(g), email)
            if count:
                switch_off(build, f'The group "{name}" has the build and {count} other testers.')
            names.append(name)
    return names


def mark(number, upload):
    build = the_build(number, upload)
    if build and not is_marked(build):
        switch_off(build, "Apple did not mark the build as internal only.",
                   " No new watch upload before the export options are repaired.")
    if build:
        print(f'Build {number} is marked "internal only".')
    path = os.environ.get("GITHUB_OUTPUT")
    if path:
        with open(path, "a", encoding="utf-8") as f:
            f.write(f"give={'yes' if build else 'no'}\n")


def give(number, notes):
    build = find(number)
    a = attributes(build or {})
    if a.get("processingState") != "VALID" or a.get("expired") or not is_marked(build):
        raise Stop("The build is not ready: it must be read by Apple, on, and marked. The step before this one looks at that.")
    email = him()
    who_has(build, email)  # before anything that Apple can refuse
    with open(notes, encoding="utf-8") as f:
        text = ab.read_notes(f.read())
    ask(lambda: ab.set_notes(build["id"], text, APP), "the text for TestFlight")  # it reads first, so again is safe
    group = our_group(email)
    if not holds(group, build):
        make(f"/betaGroups/{group['id']}/relationships/builds", {"data": [{"type": "builds", "id": build["id"]}]},
             lambda: holds(group, build))
    names = who_has(build, email)
    if GROUP not in names:
        raise Stop(f'The group "{GROUP}" does not hold the build.')
    tell(f"RESULT: {version_here()} ({number}): {MARK}; groups with it: {', '.join(names)}; other testers: 0")


def named(number, step):
    """step(). Each red end says in one line which build it is, if it can still be installed, and how to look again."""
    try:
        step()
    except BaseException as e:
        state = f"Build {number}: {words(e)}"
        if not isinstance(e, SwitchedOff):
            state += f" Build {number} may be at Apple and is not checked."
        raise Stop(f"{state} Start only this job again: {was.how_again(os.environ.get('GITHUB_RUN_ID', '?'))}")


def main(argv):
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="what", required=True)
    f = sub.add_parser("first")
    f.add_argument("--mode", choices=("try", "upload"), required=True)
    f.add_argument("--number", type=int, required=True)
    m = sub.add_parser("mark")
    m.add_argument("--number", type=int, required=True)
    m.add_argument("--upload", required=True)
    g = sub.add_parser("give")
    g.add_argument("--number", type=int, required=True)
    g.add_argument("--notes", required=True)
    a = ap.parse_args(argv)
    if a.what == "first":
        first(a.mode, a.number)
    elif a.what == "mark":
        named(a.number, lambda: mark(str(a.number), a.upload))
    else:
        named(a.number, lambda: give(str(a.number), a.notes))
    return 0


if __name__ == "__main__":
    sys.exit(run(sys.argv[1:]))
