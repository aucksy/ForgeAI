"""R-1275: asc_watch.py, the checks before and after an Apple Watch test build
(openspec/changes/apple-watch-first-test-build, design 3). Apple, GitHub and git are doubles that note each request.
The address in here is made up."""
import contextlib
import io
import json
import os
import re
import sys
import tempfile
import unittest
import urllib.error
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import asc_watch as aw  # noqa: E402

HIM = "someone.test+1@example.com"
X, N = "0.87.0", 57
HEAD, OUT = "h" * 40, "a" * 40  # this commit, and the commit of the iPhone app that is out
NORMAL = "iPhone upload to TestFlight (draft, not in use yet)"
UPLOAD = "Apple Watch test build for Aakash, upload"
PAIR_JOBS = {"kit (Swift package tests)": "success", "watch (iPhone app with the watch app)": "success",
             "pair (a simulated iPhone and Apple Watch talk)": "success"}


def apple_error(code, text="no"):
    """What asc_beta.call raises for an answer of Apple that is an error."""
    try:
        try:
            raise urllib.error.HTTPError("https://api.example.com", code, text, {}, None)
        except urllib.error.HTTPError:
            raise SystemExit(f"::error::App Store Connect GET /x -> {code}: {text}")
    except SystemExit as e:
        return e


def build(number, version=X, state="VALID", mark="APP_STORE_ELIGIBLE", **more):
    return {"id": f"b{number}-{version}", "x": version,
            "attributes": {"version": str(number), "processingState": state, "buildAudienceType": mark, **more}}


def group(name, internal=True, auto=False, testers=(), builds=()):
    return {"attributes": {"name": name, "isInternalGroup": internal, "hasAccessToAllBuilds": auto},
            "testers": list(testers), "builds": list(builds)}


def run(title, sha=HEAD, end="success", number=1, message="x", status="completed"):
    return {"display_title": title, "head_sha": sha, "conclusion": end, "run_number": number, "status": status,
            "head_commit": {"message": message}, "id": abs(hash((title, sha, end, number, message)))}


class World(unittest.TestCase):
    """Everything is good; each test makes one thing bad."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = tmp.name
        self.put("apps/mobile/targets/watch/WatchRoot.swift", "struct WatchRoot {}")
        self.put("apps/mobile/app.json", json.dumps({"expo": {"version": X}}))
        self.put("notes.txt", "Hello")
        self.asked, self.waited, self.git_asked = [], 0, []
        self.errors_of = {}  # "METHOD path" -> errors, one for each request
        self.page = 200
        # Apple
        self.users = ["other@example.com", HIM.upper()]
        self.groups = {"g1": group("Friends test", internal=False, testers=["friend@example.com"])}
        self.builds = [build(1)]
        self.testers = {}  # id -> address
        self.testers_of_app = None
        self.bundle_ids = ["com.mettleup.app", "com.mettleup.app.watchkitapp"]
        self.keep_mark = True
        # GitHub
        self.runs = {
            "ios-release.yml": [run(UPLOAD, number=N, end=None, status="in_progress"), run(NORMAL, OUT, number=50)],
            "ci.yml": [run("Checks")], "apple-watch.yml": [run("Apple Watch link")],
            "ios.yml": [run("iPhone build (simulator)")]}
        self.jobs = dict(PAIR_JOBS)
        # git
        self.inside = {"origin/main", OUT}
        self.missing = set()
        self.changed = {}  # from -> the app files that differ
        self.env = {"TESTFLIGHT_EMAIL": HIM}

    def put(self, path, text):
        full = os.path.join(self.root, *path.split("/"))
        os.makedirs(os.path.dirname(full), exist_ok=True)
        with open(full, "w", encoding="utf-8") as f:
            f.write(text)
        return full

    # ---- the doubles
    def call(self, method, path, body=None, params=None):
        self.asked.append((method, path, body, params))
        errors = self.errors_of.get(f"{method} {path.split('?')[0]}")
        if errors:
            e = errors.pop(0)
            if e == "arrives":  # Apple does it, and the answer gets lost
                self.answer(method, path, body, params or {})
                raise urllib.error.URLError("lost")
            if e:
                raise e
        return self.answer(method, path, body, params or {})

    def rows(self, rows, path, included=()):
        """One page of a list, with a link to the next page as Apple gives it."""
        base, _, start = path.partition("#")
        start = int(start or 0)
        res = {"data": rows[start:start + self.page], "included": list(included)}
        if len(rows) > start + self.page:
            res["links"] = {"next": f"{base}#{start + self.page}"}
        return res

    def answer(self, method, path, body, params):
        what = path.split("#")[0]
        if method == "GET":
            if what == "/users":
                return self.rows([{"id": u, "attributes": {"username": u}} for u in self.users], path)
            if what == "/betaGroups":
                return self.rows([{"id": i, "attributes": dict(g["attributes"])} for i, g in self.groups.items()], path)
            m = re.fullmatch(r"/betaGroups/(\w+)/betaTesters", what)
            if m:
                return self.rows([{"id": t, "attributes": {"email": t}} for t in self.groups[m[1]]["testers"]], path)
            m = re.fullmatch(r"/betaGroups/(\w+)/relationships/builds", what)
            if m:
                return self.rows([{"id": b} for b in self.groups[m[1]]["builds"]], path)
            if what == "/builds":
                found = [b for b in self.builds
                         if params.get("filter[version]", b["attributes"]["version"]) == b["attributes"]["version"]
                         and params.get("filter[preReleaseVersion.version]", b["x"]) == b["x"]]
                return self.rows([{"id": b["id"], "attributes": dict(b["attributes"]), "relationships": {
                    "preReleaseVersion": {"data": {"id": "v" + b["x"]}}}} for b in found], path,
                    [{"type": "preReleaseVersions", "id": "v" + b["x"], "attributes": {"version": b["x"]}} for b in found])
            m = re.fullmatch(r"/builds/([\w.-]+)", what)
            if m:
                return {"data": next(b for b in self.builds if b["id"] == m[1])}
            if what.endswith("/betaBuildLocalizations"):
                return {"data": [{"id": "l1", "attributes": {"locale": "en-US", "whatsNew": ""}}]}
            if what == "/bundleIds":
                return self.rows([{"id": b, "attributes": {"identifier": b}} for b in self.bundle_ids], path)
            if what == "/betaTesters":
                ours = self.testers if "filter[apps]" not in params or self.testers_of_app is None else self.testers_of_app
                return self.rows([{"id": i, "attributes": {"email": e}} for i, e in ours.items()], path)
        data = (body or {}).get("data")
        if method == "PATCH" and what.startswith("/builds/"):
            next(b for b in self.builds if b["id"] == data["id"])["attributes"].update(data["attributes"])
            return {}
        if method == "PATCH" and what.startswith("/betaBuildLocalizations/"):
            return {}
        if method == "POST" and what == "/bundleIds":
            self.bundle_ids.append(data["attributes"]["identifier"])
            return {}
        if method == "POST" and what == "/betaGroups":
            self.groups["new"] = {"attributes": dict(data["attributes"]), "testers": [], "builds": []}
            return {}
        if method == "POST" and what == "/betaTesters":
            self.groups[data["relationships"]["betaGroups"]["data"][0]["id"]]["testers"].append(data["attributes"]["email"])
            return {}
        m = re.fullmatch(r"/betaGroups/(\w+)/relationships/(betaTesters|builds)", what)
        if method == "POST" and m:
            for row in data:
                g = self.groups[m[1]]
                g["testers" if m[2] == "betaTesters" else "builds"].append(self.testers.get(row["id"], row["id"]))
            return {}
        raise AssertionError(f"no answer for {method} {path}")

    def api(self, path):
        page = int(path.rsplit("page=", 1)[1])
        m = re.search(r"/workflows/([\w.-]+)/runs", path)
        if m:
            rows = self.runs[m[1]]
            if isinstance(rows, Exception):
                raise rows
            return {"workflow_runs": rows[100 * (page - 1):100 * page]}
        return {"jobs": [{"name": k, "conclusion": v, "run_attempt": 1} for k, v in self.jobs.items()]}

    def git(self, *args, fetch=True):
        self.git_asked.append(args)
        if args[0] == "rev-parse":
            if args[-1] == "HEAD":
                return 0, HEAD
            sha = args[-1].split("^")[0]
            return (1, "") if sha in self.missing else (0, sha)
        if args[0] == "fetch":
            self.missing.discard(args[-1])
            return 0, ""
        if args[0] == "merge-base":
            self.assertNotIn(args[2], self.missing)
            return (0 if args[2] in self.inside else 1), ""
        self.assertEqual(args[0], "diff")
        start = next(a for a in args[1:] if not a.startswith("--"))
        self.assertIn(":!apps/mobile/targets/watch-pictures", args)
        return 0, "\n".join(self.changed.get(start, []))

    def wait(self, seconds):
        self.waited += seconds

    def go(self, *argv):
        out = io.StringIO()
        with mock.patch.object(aw.ab, "call", self.call), mock.patch.object(aw.pg, "api", self.api), \
                mock.patch.object(aw, "git", self.git), mock.patch.object(aw, "wait", self.wait), \
                mock.patch.object(aw, "ROOT", self.root), mock.patch.dict(os.environ, self.env, clear=False), \
                contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
            code = aw.run(list(argv))
        return code, out.getvalue()

    def sent(self, method):
        return [(p, b) for m, p, b, _ in self.asked if m == method]


class First(World):
    def first(self, mode="upload"):
        return self.go("first", "--mode", mode, "--number", str(N))

    def bad(self, words):
        """upload: red with these words and no POST. try: the same words as a warning, and the app name is made."""
        self.bundle_ids.remove("com.mettleup.app.watchkitapp")
        code, out = self.first()
        self.assertEqual(code, 1, out)
        self.assertIn("::error::", out)
        self.assertIn(words, out)
        self.assertEqual(self.sent("POST"), [])
        code, out = self.first("try")
        self.assertEqual(code, 0, out)
        self.assertRegex(out, "::warning::.*" + re.escape(words))
        self.assertIn("The app name was made.", out)

    def test_all_good(self):
        for mode in ("upload", "try"):
            code, out = self.first(mode)
            self.assertEqual(code, 0, out)
            self.assertNotIn("::", out)
            self.assertIn("The app name is there.", out)
        self.assertEqual(self.sent("POST") + self.sent("PATCH"), [])

    # 1
    def test_no_real_pages(self):
        os.remove(os.path.join(self.root, "apps", "mobile", "targets", "watch", "WatchRoot.swift"))
        self.bad("This commit has no Apple Watch pages (R-1167).")

    # 2
    def test_main_has_new_app_files(self):
        self.inside.remove("origin/main")
        self.changed["HEAD...origin/main"] = ["apps/mobile/src/a.ts"]
        self.bad("Join the newest main first.")

    def test_main_has_only_new_papers(self):
        self.inside.remove("origin/main")
        self.assertEqual(self.first()[0], 0)

    def test_git_gives_no_answer(self):
        real = self.git
        self.git = lambda *a, **k: (128, "") if a[0] == "merge-base" else real(*a, **k)
        self.bad("not known")

    # 3
    def test_his_iphone_app_is_not_inside(self):
        self.inside.remove(OUT)
        self.bad(f"This commit does not hold {OUT[:9]}, the iPhone app that is out.")

    def test_the_newest_green_normal_upload_counts(self):
        self.runs["ios-release.yml"] = [run(UPLOAD, "w" * 40, number=56), run(NORMAL, "r" * 40, "failure", 55),
                                        run(NORMAL, OUT, number=50), run(NORMAL, "o" * 40, number=40)]
        self.assertEqual(self.first()[0], 0)

    def test_a_commit_that_is_not_in_the_clone_is_fetched(self):
        self.missing.add(OUT)
        self.assertEqual(self.first()[0], 0)
        self.assertIn(("fetch", "--quiet", "origin", OUT), self.git_asked)

    def test_the_list_of_uploads_cannot_be_read(self):
        self.runs["ios-release.yml"] = urllib.error.URLError("no answer")
        self.bad("not known")

    # 4
    def test_each_workflow_must_be_green(self):
        for file in ("ci.yml", "apple-watch.yml", "ios.yml"):
            with self.subTest(file=file):
                self.setUp()
                self.runs[file] = [run("iPhone build (simulator)", end="failure")]
                self.bad(f"No green run of {file} for these app files.")

    def test_a_run_of_other_app_files_does_not_count(self):
        self.runs["ci.yml"] = [run("Checks", "c" * 40)]
        self.changed["c" * 40] = ["apps/mobile/src/a.ts"]
        self.bad("No green run of ci.yml")

    def test_a_run_of_another_commit_with_the_same_app_files_counts(self):
        self.runs["ci.yml"] = [run("Checks", "c" * 40)]
        self.assertEqual(self.first()[0], 0)

    def test_a_run_of_a_commit_that_is_gone_does_not_count(self):
        self.runs["ci.yml"] = [run("Checks", "c" * 40)]
        self.missing.add("c" * 40)
        self.bad("No green run of ci.yml")

    def test_a_trial_of_some_iphone_flows_does_not_count(self):
        self.runs["ios.yml"] = [run("iPhone trial only=a,b")]
        self.bad("No green run of ios.yml")

    def test_the_whole_iphone_run_of_a_landing_counts(self):
        self.runs["ios.yml"] = [run("iPhone build (simulator) [land abc]")]
        self.assertEqual(self.first()[0], 0)

    def test_the_two_devices_must_have_talked(self):
        for name in list(PAIR_JOBS):
            with self.subTest(job=name):
                self.setUp()
                self.jobs[name] = "skipped"
                self.bad("No green run of apple-watch.yml")

    def test_the_app_of_an_earlier_run_is_good(self):
        self.jobs["watch (iPhone app with the watch app)"] = "skipped"
        self.runs["apple-watch.yml"] = [run("x", message="Test only [app-from 123]")]
        self.assertEqual(self.first()[0], 0)

    def test_only_the_newest_300_runs_are_read(self):
        self.runs["ci.yml"] = [run("Checks", end="failure", number=n) for n in range(300)] + [run("Checks")]
        self.bad("No green run of ci.yml")

    # 5
    def test_no_normal_build_of_this_version(self):
        for builds in ([], [build(1, mark="INTERNAL_ONLY")], [build(1, state="FAILED")], [build(50, "0.86.0")]):
            with self.subTest(builds=builds):
                self.setUp()
                self.builds = builds
                self.bad(f"Apple has no normal iPhone build of {X} yet. Send that one first.")

    def test_only_a_build_of_a_watch_run_without_the_mark(self):
        self.builds = [build(55)]
        self.runs["ios-release.yml"].insert(0, run(UPLOAD, number=55))
        self.bad("Apple has no normal iPhone build")

    def test_the_number_must_be_higher(self):
        for number, good in ((56, True), (57, False), (58, False), ("1.2", True), ("57.0", False), ("57.1", False)):
            with self.subTest(number=number):
                self.setUp()
                self.builds.append(build(number, state="PROCESSING"))
                if good:
                    self.assertEqual(self.first()[0], 0)
                else:
                    self.bad(f"Build number {N} is not higher than {number}.")

    def test_a_higher_version_at_apple(self):
        self.builds.append(build(3, "0.100.0"))
        self.bad(f"Apple has 0.100.0 already, this commit is {X}.")

    def test_a_normal_upload_waits(self):
        for status in ("queued", "in_progress", "waiting"):
            with self.subTest(status=status):
                self.setUp()
                self.runs["ios-release.yml"].insert(0, run(NORMAL, number=58, end=None, status=status))
                self.bad("A normal upload is on its way. Start again when it has ended.")

    # 6
    def test_no_secret(self):
        for value in ("", "  "):
            self.setUp()
            self.env["TESTFLIGHT_EMAIL"] = value
            self.bad("does not match")

    def test_he_is_no_user_of_the_team(self):
        self.users = ["other@example.com"]
        self.bad("does not match: the Apple Account of TestFlight on his iPhone is no user of the Apple team")

    def test_he_is_on_the_second_page(self):
        self.page = 1
        code, out = self.first()
        self.assertEqual(code, 0, out)
        self.assertIn("matches", out)
        self.assertNotIn("example.com", out)

    def test_an_automatic_group_with_only_him(self):
        self.groups["g2"] = group("Team", auto=True, testers=[HIM])
        self.assertEqual(self.first()[0], 0)

    def test_an_automatic_group_with_one_other_on_the_second_page(self):
        self.page = 1
        self.groups["g2"] = group("Team", auto=True, testers=[HIM, "other@example.com"])
        self.bad('The group "Team" gets each new build by itself and has 1 other testers.')

    # 7
    def test_the_app_name_is_made_with_four_fields(self):
        self.bundle_ids = ["com.mettleup.app", "com.mettleup.app.watchkitapp.more"]
        code, out = self.first("try")
        self.assertEqual(code, 0, out)
        self.assertEqual(self.sent("POST"), [("/bundleIds", {"data": {"type": "bundleIds", "attributes": {
            "identifier": "com.mettleup.app.watchkitapp", "name": "MettleUp Watch", "platform": "IOS"}}})])

    def test_apple_refuses_the_app_name(self):
        self.bundle_ids = []
        self.errors_of["POST /bundleIds"] = [apple_error(403, "This key may not do that")]
        code, out = self.first("try")
        self.assertEqual(code, 1)
        self.assertIn("This key may not do that", out)
        self.assertEqual(len(self.sent("POST")), 1)

    def test_the_answer_got_lost_but_the_name_was_made(self):
        self.bundle_ids = []
        self.errors_of["POST /bundleIds"] = ["arrives"]
        self.assertEqual(self.first("try")[0], 0)
        self.assertEqual(len(self.sent("POST")), 1)

    def test_the_app_name_is_made_but_not_shown(self):
        class Behind(list):
            def append(self, _):
                pass
        self.bundle_ids = Behind()
        code, out = self.first()
        self.assertEqual(code, 1, out)
        # A re-run of this job starts the job `upload` too, and that one takes no re-run.
        self.assertIn("does not show it. Start a new run, not a re-run.", out)

    # the tries
    def test_two_errors_and_then_an_answer(self):
        for e in (urllib.error.URLError("x"), apple_error(429), apple_error(503)):
            self.setUp()
            self.errors_of["GET /users"] = [e, e]
            self.assertEqual(self.first()[0], 0)
            self.assertEqual(self.waited, 20)

    def test_three_errors_are_not_known(self):
        self.errors_of["GET /users"] = [apple_error(500)] * 6
        self.bad("not known: the users of the Apple team")

    def test_a_refusal_is_an_answer(self):
        self.errors_of["GET /users"] = [apple_error(403, "no right")]
        code, out = self.first()
        self.assertEqual((code, self.waited), (1, 0))
        self.assertIn("no right", out)

    def test_the_real_call_of_asc_beta_shows_its_code(self):
        error = urllib.error.HTTPError("https://x", 503, "x", {}, io.BytesIO(b"busy"))
        with mock.patch.object(aw.ab, "token", lambda: "t"), mock.patch.object(aw, "wait", self.wait), \
                mock.patch.object(aw.ab.urllib.request, "urlopen", side_effect=error) as net:
            with self.assertRaises(aw.NotKnown):
                aw.apple("/users", "the users")
        self.assertEqual((net.call_count, self.waited), (3, 20))


class After(World):
    def setUp(self):
        super().setUp()
        self.builds.append(build(N, mark="INTERNAL_ONLY"))
        self.bid = self.builds[-1]["id"]

    def after(self, upload="success"):
        return self.go("after", "--number", str(N), "--upload", upload, "--notes", os.path.join(self.root, "notes.txt"))

    def off(self):
        return self.builds[-1]["attributes"].get("expired") is True

    def red(self, words, upload="success"):
        code, out = self.after(upload)
        self.assertEqual(code, 1, out)
        self.assertIn(words, out)
        self.assertNotIn("RESULT", out)
        return out

    def good(self, upload="success"):
        code, out = self.after(upload)
        self.assertEqual(code, 0, out)
        self.assertIn(f"RESULT: {X} ({N}): INTERNAL_ONLY; groups with it: Apple Watch test; other testers: 0", out)
        ours = [g for g in self.groups.values() if g["attributes"]["name"] == "Apple Watch test"]
        self.assertEqual([(g["testers"], g["builds"]) for g in ours], [([HIM], [self.bid])])
        self.assertEqual(self.groups["g1"]["builds"], [])
        self.assertFalse(self.off())

    # 1
    def test_group_and_tester_are_new(self):
        self.good()
        self.assertEqual(self.sent("POST")[0], ("/betaGroups", {"data": {
            "type": "betaGroups", "attributes": {"name": "Apple Watch test", "isInternalGroup": True,
                                                 "hasAccessToAllBuilds": False},
            "relationships": {"app": {"data": {"type": "apps", "id": "6836681097"}}}}}))

    def test_the_mac_job_is_red_and_the_build_is_there(self):
        self.good("failure")

    def test_nothing_was_sent(self):
        self.builds.pop()
        code, out = self.after("failure")
        self.assertEqual(code, 0)
        self.assertIn("Nothing was sent.", out)
        self.assertEqual(self.waited, 600)
        self.assertEqual(self.sent("POST"), [])

    def test_switched_off_already(self):
        self.builds[-1]["attributes"]["expired"] = True
        code, out = self.after()
        self.assertEqual(code, 0)
        self.assertIn(f"Build {N} is switched off.", out)
        self.assertEqual(self.sent("POST"), [])

    def test_apple_refuses_the_build(self):
        for state in ("FAILED", "INVALID"):
            self.builds[-1]["attributes"]["processingState"] = state
            self.red("Apple refused the build. The reason is in Apple's mail to the account.")

    def test_apple_needs_too_long(self):
        self.builds[-1]["attributes"]["processingState"] = "PROCESSING"
        self.red("Apple still reads the build. Start only this job again.")
        self.assertEqual(self.waited, 45 * 60)

    def test_apple_reads_the_build_for_a_while(self):
        self.builds[-1]["attributes"]["processingState"] = "PROCESSING"
        wait = self.wait

        def later(seconds):
            wait(seconds)
            if self.waited >= 180:
                self.builds[-1]["attributes"]["processingState"] = "VALID"
        self.wait = later
        self.good()

    # 2
    def test_no_mark(self):
        for mark in ("APP_STORE_ELIGIBLE", None):
            with self.subTest(mark=mark):
                self.setUp()
                self.builds[-1]["attributes"]["buildAudienceType"] = mark
                self.red("Apple did not mark the build as internal only. It is switched off, nobody can install it. No new "
                         "watch upload before the export options are repaired.")
                self.assertTrue(self.off())
                self.assertEqual([p for p, _ in self.sent("PATCH")], [f"/builds/{self.bid}"])
                self.assertEqual(self.sent("POST"), [])

    def test_no_mark_and_apple_does_not_switch_it_off(self):
        self.builds[-1]["attributes"]["buildAudienceType"] = None
        self.errors_of[f"PATCH /builds/{self.bid}"] = [apple_error(409)]
        out = self.red("could NOT be switched off")
        self.assertNotIn("nobody can install it", out)

    # 3
    def test_the_notes_are_set(self):
        self.good()
        self.assertEqual([b["data"]["attributes"] for p, b in self.sent("PATCH")], [{"whatsNew": "Hello"}])

    # 4
    def test_the_group_is_there(self):
        self.groups["g2"] = group("Apple Watch test", testers=[HIM])
        self.good()
        self.assertEqual([p for p, _ in self.sent("POST")], ["/betaGroups/g2/relationships/builds"])

    def test_a_second_start_changes_nothing(self):
        self.groups["g2"] = group("Apple Watch test", testers=[HIM], builds=[self.bid])
        self.good()
        self.assertEqual(self.sent("POST"), [])

    def test_the_group_is_automatic(self):
        self.groups["g2"] = group("Apple Watch test", auto=True, testers=[HIM])
        self.red("gets each new build by itself")

    def test_an_outside_group_with_the_same_name_is_not_taken(self):
        self.groups["g2"] = group("Apple Watch test", internal=False, testers=["friend@example.com"])
        self.after()
        self.assertEqual(self.groups["g2"]["builds"], [])

    def test_a_second_tester_in_the_group(self):
        self.groups["g2"] = group("Apple Watch test", testers=[HIM, "other@example.com"])
        self.red("must hold only him")
        self.assertEqual(self.groups["g2"]["builds"], [])

    # 5
    def test_one_tester_record(self):
        self.testers = {"t1": HIM}
        self.good()
        self.assertIn(("/betaGroups/new/relationships/betaTesters", {"data": [{"type": "betaTesters", "id": "t1"}]}),
                      self.sent("POST"))

    def test_two_tester_records_and_one_is_of_our_app(self):
        self.testers, self.testers_of_app = {"t1": HIM, "t2": HIM}, {"t2": HIM}
        self.good()

    def test_two_tester_records_of_our_app(self):
        self.testers = {"t1": HIM, "t2": HIM}
        self.red("2 tester records for one address")

    def test_no_secret(self):
        self.env["TESTFLIGHT_EMAIL"] = ""
        self.red("does not match")

    # 7
    def test_another_group_with_a_tester_holds_the_build(self):
        self.groups["g1"]["builds"] = [self.bid]
        self.red("1 other testers")
        self.assertTrue(self.off())

    def test_an_automatic_group_with_another_tester(self):
        self.groups["g2"] = group("Team", auto=True, testers=["other@example.com"])
        self.red("1 other testers")
        self.assertTrue(self.off())


class Clean(World):
    FORMS = (HIM, "someone.test%2B1%40example.com")

    def check(self, code, out):
        self.assertEqual(code, 1)
        self.assertIn("(email)", out)
        for part in ("someone", "test+1", "%2B1", "example.com", "Traceback"):
            self.assertNotIn(part, out)

    def test_each_kind_of_error(self):
        for address in self.FORMS:
            for error in (SystemExit(f"::error::GET /betaTesters?filter={address} -> 409: {address}."),
                          urllib.error.URLError(f"no answer for {address}"), KeyError(address),
                          json.JSONDecodeError("bad", address, 0), RuntimeError(f"<{address}>")):
                with self.subTest(error=type(error).__name__, address=address):
                    def main(argv):
                        print(f"asked for {address}")
                        raise error
                    with mock.patch.object(aw, "main", main):
                        code, out = self.go()
                    self.check(code, out)
                    self.assertIn("::error::", out)

    def test_a_print_in_two_pieces_and_with_no_line_end(self):
        def main(argv):
            sys.stdout.write("him: someone.te")
            sys.stdout.write("st+1@example.com")
            sys.stderr.write("him: " + self.FORMS[1])
            return 1
        with mock.patch.object(aw, "main", main):
            self.check(*self.go())

    def test_a_group_name_with_an_address(self):
        self.groups["g2"] = group(f"For {HIM}", auto=True, testers=["other@example.com"])
        code, out = self.go("first", "--mode", "upload", "--number", "57")
        self.check(code, out)

    def test_the_summary_is_clean(self):
        path = os.path.join(self.root, "s.md")
        self.env["GITHUB_STEP_SUMMARY"] = path
        with mock.patch.dict(os.environ, self.env):
            aw.summary("for " + HIM)
        with open(path, encoding="utf-8") as f:
            self.assertEqual(f.read(), "for (email)\n")

    def test_the_secret_itself_in_another_form(self):
        with mock.patch.dict(os.environ, {"TESTFLIGHT_EMAIL": "him@local"}):
            self.assertEqual(aw.scrub("HIM@local"), "(email)")

    def test_other_text_stays(self):
        for text in ("actions/checkout@v4", "RESULT: 0.87.0 (57): INTERNAL_ONLY"):
            self.assertEqual(aw.scrub(text), text)


class Words(unittest.TestCase):
    def test_the_text_for_testflight(self):
        with open(os.path.join(aw.ROOT, "docs", "release", "apple-watch-test.txt"), encoding="utf-8") as f:
            text = aw.ab.read_notes(f.read())
        self.assertTrue(text.startswith("This is the first MettleUp with an Apple Watch app. Only you have it."))
        self.assertTrue(text.endswith("Then follow the list that I sent you."))


if __name__ == "__main__":
    unittest.main()
