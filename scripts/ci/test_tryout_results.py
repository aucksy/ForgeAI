"""Try-out results kept by exact versions (R-1099 12a A1.8; task 1.13; A4's gate reads them).

Each round writes one file on the orphan branch tryout-results; a lookup matches a record only when every file id,
the app key and the three versions are equal, whatever branch wrote it. A temp git repo with a local bare remote;
seconds, no network.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import tryout_results as T  # noqa: E402

VERS = {"maestro": "2.0.10", "image": "ubuntu24 20261201", "runtime": "android-34"}


def git(cwd, *args):
    r = subprocess.run(["git", *args], cwd=cwd, capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(r.stderr)
    return r.stdout.strip()


def write(root, rel, text):
    p = os.path.join(root, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)


def land_key(root, sha):
    import land
    return land.change_key(git(root, "merge-base", "origin/main", sha), sha, cwd=root) or ""


_TEMPLATE = []  # the starting repo, built once per test run and copied for each case (see Repo.setUp)


def _template():
    """The starting work repo and bare remote, built once. On Windows each git call costs about 0.1 to 0.5 s, and
    building them per case made this file take over the pre-push hook's 120 s (20 Dec 2026)."""
    if not _TEMPLATE:
        import atexit
        tmp = tempfile.mkdtemp()
        atexit.register(shutil.rmtree, tmp, True)
        _build(tmp)
        _TEMPLATE.append(tmp)
    return _TEMPLATE[0]


def _build(tmp):
    remote = os.path.join(tmp, "remote.git")
    root = os.path.join(tmp, "work")
    git(tmp, "init", "-q", "--bare", remote)
    git(tmp, "init", "-q", "-b", "main", root)
    git(root, "config", "user.email", "t@example.com")
    git(root, "config", "user.name", "t")
    git(root, "config", "core.autocrlf", "false")
    git(root, "remote", "add", "origin", remote)
    write(root, "apps/mobile/qa/uat-x.yaml", "appId: com.mettleup.app\n---\n- runFlow: sub-a.yaml\n")
    write(root, "apps/mobile/qa/sub-a.yaml", "appId: com.mettleup.app\n---\n- launchApp\n")
    write(root, "apps/mobile/qa/run-device-qa.sh", "echo qa\n")
    write(root, "apps/mobile/qa/run-journeys.sh", "echo j\n")
    write(root, "apps/mobile/src/a.ts", "export const a = 1\n")
    write(root, ".maestro/ios/ios-x.yaml", "appId: com.mettleup.app\n---\n- runFlow:\n    file: sub/ios-s.yaml\n")
    write(root, ".maestro/ios/sub/ios-s.yaml", "appId: com.mettleup.app\n---\n- launchApp\n")
    git(root, "add", "-A")
    git(root, "commit", "-q", "-m", "one")
    git(root, "push", "-q", "origin", "main")


class Repo(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        os.rmdir(self.tmp)
        shutil.copytree(_template(), self.tmp)
        self.remote = os.path.join(self.tmp, "remote.git")
        self.root = os.path.join(self.tmp, "work")
        git(self.root, "remote", "set-url", "origin", self.remote)
        self.sha = git(self.root, "rev-parse", "HEAD")

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def rec(self, test="apps/mobile/qa/uat-x.yaml", profile="owner", verdict="clean"):
        return {"test": test, "kind": "android", "profile": profile, "verdict": verdict, "faults": 0,
                "first_step": ""}

    def add(self, run_id, branch="lab/x", date="2026-12-19", recs=None, **kw):
        return T.add(recs or [self.rec()], run_id=run_id, attempt=1, branch=branch, sha=self.sha, date=date,
                     root=self.root, app_key=kw.get("app_key", "K1"), minutes={"build": 1, "setup": 2, "tests": 3,
                                                                                "wait": 0}, **VERS)

    def on_branch(self, text="export const a = 2\n"):
        """A commit off origin/main that changes app code, so the round's change key is not empty (task 4.2 a)."""
        write(self.root, "apps/mobile/src/a.ts", text)
        git(self.root, "commit", "-qam", "branch code")
        self.sha = git(self.root, "rev-parse", "HEAD")
        import land
        return land.change_key(git(self.root, "merge-base", "origin/main", self.sha), self.sha, cwd=self.root)

    def branch_files(self):
        git(self.root, "fetch", "-q", "origin", "+tryout-results:refs/remotes/origin/tryout-results")
        return sorted(git(self.root, "ls-tree", "-r", "--name-only", "origin/tryout-results").split())


class FileIds(Repo):
    def test_android_flow_with_one_sub_flow(self):
        ids = T.file_ids("android", "apps/mobile/qa/uat-x.yaml", self.sha, root=self.root)
        self.assertEqual(ids, [git(self.root, "rev-parse", f"{self.sha}:apps/mobile/qa/uat-x.yaml"),
                               git(self.root, "rev-parse", f"{self.sha}:apps/mobile/qa/sub-a.yaml")])

    def test_ios_flow_walks_its_run_flow_files(self):
        ids = T.file_ids("ios", ".maestro/ios/ios-x.yaml", self.sha, root=self.root)
        self.assertEqual(ids, [git(self.root, "rev-parse", f"{self.sha}:.maestro/ios/ios-x.yaml"),
                               git(self.root, "rev-parse", f"{self.sha}:.maestro/ios/sub/ios-s.yaml")])

    def test_typecheck_folder_is_one_tree_id(self):
        ids = T.file_ids("typecheck", "apps/mobile", self.sha, root=self.root)
        self.assertEqual(len(ids), 1)
        self.assertRegex(ids[0], r"^[0-9a-f]{40}$")
        self.assertEqual(git(self.root, "cat-file", "-t", ids[0]), "tree")

    def test_whole_android_blobs_in_path_order(self):
        ids = T.file_ids("whole-android", "whole-android", self.sha,
                         extra=["apps/mobile/qa/sub-a.yaml", "apps/mobile/qa/run-device-qa.sh"], root=self.root)
        self.assertEqual(ids, [git(self.root, "rev-parse", f"{self.sha}:apps/mobile/qa/run-device-qa.sh"),
                               git(self.root, "rev-parse", f"{self.sha}:apps/mobile/qa/sub-a.yaml")])

    def test_journey_and_unit(self):
        rev = lambda p: git(self.root, "rev-parse", f"{self.sha}:{p}")  # noqa: E731
        j = T.file_ids("journey", "J3", self.sha, extra=["apps/mobile/src/a.ts"], root=self.root)
        self.assertEqual(j, [rev("apps/mobile/qa/run-journeys.sh"), rev("apps/mobile/src/a.ts")])
        u = T.file_ids("unit", "apps/mobile/src/a.ts", self.sha, extra={"apps/mobile/qa/sub-a.yaml": "x"},
                       root=self.root)
        self.assertEqual(u, [rev("apps/mobile/src/a.ts"), rev("apps/mobile/qa/sub-a.yaml")])


class Store(Repo):
    def test_record_keys_exactly(self):
        self.add(101)
        recs = T.day_records("2026-12-19", root=self.root)
        self.assertEqual(list(recs[0].keys()), ["test", "kind", "profile", "verdict", "faults", "first_step",
                                                "file_ids", "app_key", "change_key", "maestro", "image", "runtime",
                                                "branch", "sha", "run_id", "round", "minutes", "date"])
        self.assertEqual(recs[0]["change_key"], "")  # a round on main's own commit: no code diff, no key

    def test_a_record_from_another_branch_matches(self):
        key = self.on_branch()
        self.add(101, branch="lab/x")
        ids = T.file_ids("android", "apps/mobile/qa/uat-x.yaml", self.sha, root=self.root)
        got = T.lookup("apps/mobile/qa/uat-x.yaml", ids, key, VERS["maestro"], root=self.root)
        self.assertIsNotNone(got)
        self.assertEqual(got["branch"], "lab/x")  # looked up from land/x: the branch is never compared
        self.assertEqual(got["change_key"], key)

    def test_changed_sub_flow_blob_change_key_or_maestro_version_does_not_match(self):
        key = self.on_branch()
        self.add(101)
        ids = T.file_ids("android", "apps/mobile/qa/uat-x.yaml", self.sha, root=self.root)
        self.assertIsNone(T.lookup("apps/mobile/qa/uat-x.yaml", [ids[0], "0" * 40], key, VERS["maestro"],
                                   root=self.root))
        self.assertIsNone(T.lookup("apps/mobile/qa/uat-x.yaml", ids, "0" * 12, VERS["maestro"], root=self.root))
        self.assertIsNone(T.lookup("apps/mobile/qa/uat-x.yaml", ids, key, "2.0.11", root=self.root))

    def test_two_rounds_write_two_files(self):
        self.add(101)
        first = self.branch_files()
        self.add(102)
        self.assertEqual(self.branch_files(), ["results/2026-12-19/101-1.json", "results/2026-12-19/102-1.json"])
        self.assertEqual(first, ["results/2026-12-19/101-1.json"])
        log = git(self.root, "log", "--format=%H", "origin/tryout-results", "--", "results/2026-12-19/101-1.json")
        self.assertEqual(len(log.split()), 1)  # written once, never edited

    def test_old_files_are_deleted(self):
        self.add(90, date="2026-11-18")
        self.add(101, date="2026-12-19")
        self.assertEqual(self.branch_files(), ["results/2026-12-19/101-1.json"])

    def test_day_records_only_that_day(self):
        self.add(100, date="2026-12-18")
        self.add(101, date="2026-12-19")
        recs = T.day_records("2026-12-19", root=self.root)
        self.assertEqual([r["run_id"] for r in recs], [101])
        self.assertTrue(all(r["date"] == "2026-12-19" for r in recs))


class RoundNumber(Repo):
    """R-1099 12a A1.9 (task 1.14 d): round = 1 + DISTINCT earlier run ids of the same test on the same branch."""

    def test_two_records_a_round_count_as_one_round(self):
        both = [self.rec(profile="owner"), self.rec(profile="default")]
        self.add(201, recs=both)
        self.add(202, recs=both)
        self.add(301, branch="lab/other", recs=[self.rec(profile="owner")])
        recs = T.day_records("2026-12-19", root=self.root)
        rounds = sorted((r["branch"], r["run_id"], r["profile"], r["round"]) for r in recs)
        self.assertEqual(rounds, [("lab/other", 301, "owner", 1),
                                  ("lab/x", 201, "default", 1), ("lab/x", 201, "owner", 1),
                                  ("lab/x", 202, "default", 2), ("lab/x", 202, "owner", 2)])

    def test_build_records_counts_distinct_run_ids(self):
        earlier = [{"test": "t", "branch": "lab/x", "run_id": 1}, {"test": "t", "branch": "lab/x", "run_id": 1},
                   {"test": "t", "branch": "lab/y", "run_id": 2}, {"test": "u", "branch": "lab/x", "run_id": 3}]
        recs = T.build_records([{"test": "t", "file_ids": ["a"]}], run_id=9, branch="lab/x", sha=self.sha,
                               date="2026-12-19", root=self.root, earlier=earlier)
        self.assertEqual(recs[0]["round"], 2)

    def test_minutes_from_jobs(self):
        jobs = [{"name": "android-app / build", "created_at": "2026-12-19T10:00:00Z",
                 "started_at": "2026-12-19T10:02:00Z", "completed_at": "2026-12-19T10:22:00Z",
                 "steps": [{"name": "Set up job", "started_at": "2026-12-19T10:02:00Z",
                            "completed_at": "2026-12-19T10:03:00Z"}]},
                {"name": "android-owner / device-qa (uh)", "created_at": "2026-12-19T10:22:00Z",
                 "started_at": "2026-12-19T10:25:00Z", "completed_at": "2026-12-19T10:45:00Z",
                 "steps": [{"name": "Set up job", "started_at": "2026-12-19T10:25:00Z",
                            "completed_at": "2026-12-19T10:29:00Z"}]}]
        self.assertEqual(T.minutes_from_jobs(jobs), {"build": 19.0, "setup": 5.0, "tests": 16.0, "wait": 5.0})


class WholeAndroid(Repo):
    """Task 1.18 (c): one whole-android record per profile whose whole run ran, keyed on the plan's whole_files."""

    WHOLE = ["apps/mobile/qa/run-device-qa.sh"]

    def whole(self, verdict_b="clean", faults_b=0, line_b=""):
        return [dict(self.rec("apps/mobile/qa/uat-x.yaml", "owner"), first_line=""),
                dict(self.rec("apps/mobile/qa/uat-b.yaml", "owner", verdict_b), faults=faults_b, first_line=line_b)]

    def test_clean_whole_owner_writes_one_record(self):
        T.add([self.rec()], run_id=401, attempt=1, branch="lab/x", sha=self.sha, date="2026-12-19", root=self.root,
              whole_android=True, whole=self.whole(), whole_files=self.WHOLE)
        recs = [r for r in T.day_records("2026-12-19", root=self.root) if r["test"] == "whole-android"]
        self.assertEqual(len(recs), 1)
        r = recs[0]
        self.assertEqual((r["kind"], r["profile"], r["verdict"], r["faults"]), ("whole-android", "owner", "clean", 0))
        self.assertEqual(r["file_ids"], T.file_ids("whole-android", "whole-android", self.sha, self.WHOLE,
                                                   root=self.root))

    def test_faults_are_summed_and_the_first_named(self):
        recs = T.whole_records(self.whole("1 fault found, first at step x (strict), line 4", 1, "x, line 4: no"),
                               self.WHOLE, self.sha, root=self.root) + \
            T.whole_records([dict(self.rec("apps/mobile/qa/uat-c.yaml", "default", "2 faults found, first ..."),
                                  faults=2, first_line="T1, line 3: wanted")], self.WHOLE, self.sha, root=self.root)
        got = {(r["profile"], r["verdict"], r["faults"]) for r in recs}
        self.assertEqual(got, {("owner", "1 fault found, first at apps/mobile/qa/uat-b.yaml: x, line 4: no", 1),
                               ("default", "2 faults found, first at apps/mobile/qa/uat-c.yaml: T1, line 3: wanted",
                                2)})

    def test_lane_samples_do_not_count(self):
        recs = T.whole_records(self.whole() + [dict(self.rec("apps/mobile/qa/tryout-samples/bad.yaml", "owner",
                                                            "2 faults found, first at step T1 (one), line 4"),
                                                   faults=2, first_line="T1, line 4: wanted")],
                               self.WHOLE, self.sha, root=self.root)
        self.assertEqual([(r["profile"], r["verdict"]) for r in recs], [("owner", "clean")])

    def test_stage2_absent_writes_none(self):
        T.add([self.rec()], run_id=402, attempt=1, branch="lab/x", sha=self.sha, date="2026-12-19", root=self.root,
              whole_android=True, whole=[], whole_files=self.WHOLE)
        T.add([self.rec()], run_id=403, attempt=1, branch="lab/x", sha=self.sha, date="2026-12-19", root=self.root,
              whole_android=False, whole=self.whole(), whole_files=self.WHOLE)
        recs = [r for r in T.day_records("2026-12-19", root=self.root) if r["test"] == "whole-android"]
        self.assertEqual(recs, [])


class PlanWiring(unittest.TestCase):
    def test_plan_main_reads_today_and_the_change_key(self):
        with open(os.path.join(HERE, "tryout_plan.py"), encoding="utf-8") as f:
            src = f.read()
        self.assertIn("day_records(", src)
        self.assertIn("land.change_key(base, head)", src)
        self.assertIn('"--no-history"', src)
        self.assertNotRegex(src, re.compile(r"refuse = lambda path: None\s+# noqa: E731  \(task 1.13"))


class CountLine(unittest.TestCase):
    """The "N records" line counts the whole-android records too (round 50424036934 printed only the flow records)."""

    def test_main_counts_the_whole_android_records(self):
        import contextlib
        import io
        from unittest import mock
        tmp = tempfile.mkdtemp()
        try:
            rec = {"test": "apps/mobile/qa/uat-x.yaml", "kind": "android", "profile": "owner", "verdict": "clean",
                   "faults": 0, "first_step": ""}
            for name, data in (("recs.json", [rec]), ("whole.json", [dict(rec, profile="default")])):
                with open(os.path.join(tmp, name), "w", encoding="utf-8") as f:
                    json.dump(data, f)
            two = [{"test": "whole-android", "profile": "owner"}, {"test": "whole-android", "profile": "default"}]
            seen = {}

            def fake_add(recs, **kw):
                seen["recs"] = recs
                return "results/2026-12-19/1-1.json"

            out = io.StringIO()
            with mock.patch.object(T, "add", fake_add), mock.patch.object(T, "whole_records", lambda *a, **k: two), \
                    contextlib.redirect_stdout(out):
                T.main(["x", "add", "--records", os.path.join(tmp, "recs.json"), "--run-id", "1", "--whole",
                        os.path.join(tmp, "whole.json"), "--whole-android", "true", "--whole-files", "[]"])
            self.assertEqual(len(seen["recs"]), 3)
            self.assertIn("try-out results: 3 records (2 whole-android) in results/2026-12-19/1-1.json",
                          out.getvalue())
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


class CodeRecords(Repo):
    """Task 2.4 (design A2.2 "Result key", A2.5): records for the code kinds, keyed by blobs, never by branch."""

    NO_VERS = {"maestro": "", "image": "", "runtime": ""}

    def setUp(self):
        super().setUp()
        write(self.root, "apps/mobile/test/a.test.ts", "import { a } from '../src/a';\n")
        write(self.root, "apps/dashboard/tsconfig.json", "{}\n")
        write(self.root, "package-lock.json", "{}\n")
        git(self.root, "add", "-A")
        git(self.root, "commit", "-q", "-m", "two")
        self.sha = git(self.root, "rev-parse", "HEAD")

    def result(self, verdict="clean"):
        return {"test": "apps/mobile/test/a.test.ts", "kind": "unit", "verdict": verdict, "faults": 0,
                "first_step": "", "app": "apps/mobile", "changed": ["apps/mobile/src/a.ts"]}

    def write_round(self, run_id, branch="lab/x"):
        recs = T.code_records([self.result()], self.sha, root=self.root, mobile_key="MK")
        return T.add(recs, run_id=run_id, attempt=1, branch=branch, sha=self.sha, date="2026-12-19", root=self.root,
                     app_key="ROUND", maestro="2.0.10", image="img", runtime="android-34")

    def ids(self):
        return T.file_ids("unit", "apps/mobile/test/a.test.ts", self.sha, extra=["apps/mobile/src/a.ts"],
                          root=self.root)

    def test_a_unit_record_matches_a_lookup_from_another_branch(self):
        self.write_round(501, branch="lab/x")
        key = land_key(self.root, self.sha)
        self.assertTrue(key)
        got = T.lookup("apps/mobile/test/a.test.ts", self.ids(), key, "", root=self.root)
        self.assertIsNotNone(got)
        self.assertEqual((got["kind"], got["branch"], got["app_key"]), ("unit", "lab/x", "MK"))
        self.assertEqual((got["maestro"], got["image"], got["runtime"]), ("", "", ""))

    def test_a_changed_reached_source_blob_gives_no_match(self):
        self.write_round(501)
        write(self.root, "apps/mobile/src/a.ts", "export const a = 2\n")
        git(self.root, "commit", "-qam", "change a")
        self.sha = git(self.root, "rev-parse", "HEAD")
        self.assertIsNone(T.lookup("apps/mobile/test/a.test.ts", self.ids(), land_key(self.root, self.sha), "",
                                   root=self.root))

    def test_round_two_of_the_same_test_reads_round_2(self):
        self.write_round(501)
        self.write_round(502)
        rounds = sorted((r["run_id"], r["round"]) for r in T.day_records("2026-12-19", root=self.root))
        self.assertEqual(rounds, [(501, 1), (502, 2)])

    def test_the_app_keys_of_the_code_kinds(self):
        rev = lambda p: git(self.root, "rev-parse", f"{self.sha}:{p}")  # noqa: E731
        self.assertEqual(T.code_app_key("apps/mobile", self.sha, root=self.root, mobile_key="MK"), "MK")
        # apps/dashboard has no lock file of its own: the workspace root's lock installs it (task 2.4 build note).
        self.assertEqual(T.code_app_key("apps/dashboard", self.sha, root=self.root),
                         rev("package-lock.json") + "," + rev("apps/dashboard/tsconfig.json"))

    def test_every_code_kind_gets_its_file_ids(self):
        rs = [dict(self.result(), kind=k, test=t) for k, t in
              (("typecheck", "apps/mobile"), ("worker", "apps/mobile/test/a.test.ts"),
               ("panel", "apps/mobile/test/a.test.ts"), ("journey", "J-1"))]
        recs = T.code_records(rs, self.sha, root=self.root, mobile_key="MK")
        self.assertEqual([r["kind"] for r in recs], ["typecheck", "worker", "panel", "journey"])
        self.assertTrue(all(r["file_ids"] and all(re.match(r"^[0-9a-f]{40}$", i) for i in r["file_ids"])
                            for r in recs), recs)


class CodeInputs(unittest.TestCase):
    """Task 2.8: the report's code records get their app and the changed files they are keyed on from the plan's code
    key (`add --code-plan`), so a changed source file gives no match (task 2.4)."""

    PLAN = {"typecheck": ["apps/mobile"], "unit": {"apps/mobile": ["apps/mobile/test/a.test.ts"]},
            "unit_changed_src": {"apps/mobile": ["apps/mobile/src/a.ts"], "apps/dashboard": ["apps/dashboard/src/b.ts"]},
            "worker": [], "panel": [], "journeys": ["J4"]}

    def test_each_kind(self):
        recs = [{"test": "apps/mobile", "kind": "typecheck"},
                {"test": "apps/mobile/test/a.test.ts", "kind": "unit"},
                {"test": "apps/dashboard/e2e/m.spec.mjs", "kind": "panel"},
                {"test": "deploy/panel/w.test.mjs", "kind": "worker"},
                {"test": "J4", "kind": "journey"}]
        got = {r["test"]: (r["app"], r["changed"]) for r in T.code_inputs(recs, self.PLAN)}
        both = ["apps/dashboard/src/b.ts", "apps/mobile/src/a.ts"]
        self.assertEqual(got["apps/mobile"], ("apps/mobile", []))
        self.assertEqual(got["apps/mobile/test/a.test.ts"], ("apps/mobile", ["apps/mobile/src/a.ts"]))
        self.assertEqual(got["apps/dashboard/e2e/m.spec.mjs"], ("apps/dashboard", ["apps/dashboard/src/b.ts"]))
        self.assertEqual(got["deploy/panel/w.test.mjs"], ("deploy/panel", both))
        self.assertEqual(got["J4"], ("apps/mobile", both))

    def test_phone_records_are_left_alone(self):
        phone = {"test": "apps/mobile/qa/x.yaml", "kind": "android"}
        self.assertEqual(T.split_code([phone]), ([phone], []))


class Matches(unittest.TestCase):
    """Task 4.2 (b): a record counts on its file ids, a non-empty change key and the Maestro pin; the app key, image
    and runtime are information only (review find 4)."""

    REC = {"test": "t", "file_ids": ["a", "b"], "app_key": "K1", "change_key": "c0ffee123456", "maestro": "2.0.10",
           "image": "ubuntu24 20261201", "runtime": "android-34"}

    def test_clean_rebase_or_another_runner_image_matches(self):
        rec = dict(self.REC, app_key="K2", image="ubuntu24 20261215", runtime="android-35")
        self.assertTrue(T.matches(rec, ["a", "b"], "c0ffee123456", "2.0.10"))

    def test_an_empty_change_key_never_matches(self):
        rec = dict(self.REC, change_key="")
        self.assertFalse(T.matches(rec, ["a", "b"], "", "2.0.10"))

    def test_another_change_key_does_not_match(self):
        self.assertFalse(T.matches(self.REC, ["a", "b"], "0123456789ab", "2.0.10"))

    def test_another_maestro_does_not_match(self):
        self.assertFalse(T.matches(self.REC, ["a", "b"], "c0ffee123456", "2.0.11"))

    # lean-enforce decision 0 (20 Dec 2026, run 50570535760): a whole Android record counts on the blobs of the
    # branch's own changed tool files and the Maestro pin, so a rebase that brings in only other files keeps it
    WHOLE = dict(REC, test="whole-android", kind="whole-android")

    def test_a_whole_record_counts_across_a_rebase_with_a_new_change_key(self):
        self.assertTrue(T.matches(self.WHOLE, ["a", "b"], "0123456789ab", "2.0.10"))

    def test_a_whole_record_stops_counting_when_a_tool_file_of_the_branch_changed(self):
        self.assertFalse(T.matches(self.WHOLE, ["a", "x"], "0123456789ab", "2.0.10"))

    def test_a_whole_record_needs_its_file_ids_and_maestro(self):
        self.assertFalse(T.matches(dict(self.WHOLE, file_ids=[]), [], "0123456789ab", "2.0.10"))
        self.assertFalse(T.matches(self.WHOLE, ["a", "b"], "0123456789ab", "2.0.11"))

    def test_a_flow_record_still_needs_its_change_key(self):
        self.assertFalse(T.matches(dict(self.REC, kind="android"), ["a", "b"], "0123456789ab", "2.0.10"))

    def test_one_other_file_id_does_not_match(self):
        self.assertFalse(T.matches(self.REC, ["a", "x"], "c0ffee123456", "2.0.10"))


class FaultyAndLatest(Repo):
    """Task 4.2 (c), (d): faulty versions and the latest versions in the store."""

    def test_faulty_add_then_load_records(self):
        T.faulty_add("apps/mobile/qa/uat-rel-f438a-pick.yaml", "1bece62b2a3c", 50275887354, "Up next",
                     date="2026-12-19", root=self.root)
        import hashlib
        h = hashlib.sha1(b"apps/mobile/qa/uat-rel-f438a-pick.yaml").hexdigest()[:12]
        self.assertEqual(self.branch_files(), [f"faulty/50275887354-{h}.json"])
        recs = T.load_records("faulty", root=self.root)
        self.assertEqual(recs, [{"kind": "faulty", "test": "apps/mobile/qa/uat-rel-f438a-pick.yaml",
                                 "blob": "1bece62b2a3c", "run_id": 50275887354, "label": "WRONG TEST", "tf": "",
                                 "words": "Up next", "date": "2026-12-19"}])

    def test_load_records_reads_both_and_filters_on_kind(self):
        self.add(101)
        T.faulty_add("apps/mobile/qa/uat-x.yaml", "aaaaaaaaaaaa", 7, "", date="2026-12-19", root=self.root)
        self.assertEqual(sorted(r["kind"] for r in T.load_records(root=self.root)), ["android", "faulty"])
        self.assertEqual([r["kind"] for r in T.load_records("android", root=self.root)], ["android"])

    def test_a_31_day_old_faulty_file_survives_the_clean_up(self):
        T.faulty_add("apps/mobile/qa/uat-x.yaml", "aaaaaaaaaaaa", 7, "", date="2026-11-18", root=self.root)
        self.add(90, date="2026-11-18")
        self.add(101, date="2026-12-19")
        files = self.branch_files()
        self.assertEqual(len([f for f in files if f.startswith("faulty/")]), 1, files)
        self.assertNotIn("results/2026-11-18/90-1.json", files)

    def test_latest_then_latest_versions(self):
        self.assertEqual(T.latest_versions("android", root=self.root), {"maestro": "", "image": "", "runtime": ""})
        p = os.path.join(self.tmp, "versions.json")
        with open(p, "w", encoding="utf-8") as f:
            json.dump(VERS, f)
        T.latest("android", p, root=self.root)
        self.assertEqual(T.latest_versions("android", root=self.root), VERS)
        self.assertIn("versions/latest-android.json", self.branch_files())

    def test_command_line_faulty_add_and_latest(self):
        from unittest import mock
        seen = []
        with mock.patch.object(T, "faulty_add", lambda *a, **k: seen.append(("f", a, k)) or "faulty/x.json"), \
                mock.patch.object(T, "latest", lambda *a, **k: seen.append(("l", a, k)) or "versions/x.json"):
            T.main(["x", "faulty-add", "--test", "apps/mobile/qa/u.yaml", "--blob", "1bece62b2a3c", "--run", "9",
                    "--words", "Up next"])
            T.main(["x", "latest", "--phone", "ios", "--file", "v.json"])
        self.assertEqual(seen[0][1][:4], ("apps/mobile/qa/u.yaml", "1bece62b2a3c", "9", "Up next"))
        self.assertEqual(seen[1][1][:2], ("ios", "v.json"))


if __name__ == "__main__":
    unittest.main()
