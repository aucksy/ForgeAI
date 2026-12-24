"""Try-out results, second part: the round numbers, the whole-android records and the records of the code kinds.

R-1174: cut out of test_tryout_results.py, which holds the small test repos. The push check runs a changed test file
alone with 120 seconds; the one file of 27 tests took 67 seconds on a quiet laptop and more than 120 on a busy one.
"""
import os
import re
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import tryout_results as T  # noqa: E402
from test_tryout_results import Repo, git, write  # noqa: E402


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
        got = T.lookup("apps/mobile/test/a.test.ts", self.ids(), "MK", self.NO_VERS, root=self.root)
        self.assertIsNotNone(got)
        self.assertEqual((got["kind"], got["branch"], got["app_key"]), ("unit", "lab/x", "MK"))
        self.assertEqual((got["maestro"], got["image"], got["runtime"]), ("", "", ""))

    def test_a_changed_reached_source_blob_gives_no_match(self):
        self.write_round(501)
        write(self.root, "apps/mobile/src/a.ts", "export const a = 2\n")
        git(self.root, "commit", "-qam", "change a")
        self.sha = git(self.root, "rev-parse", "HEAD")
        self.assertIsNone(T.lookup("apps/mobile/test/a.test.ts", self.ids(), "MK", self.NO_VERS, root=self.root))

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


if __name__ == "__main__":
    unittest.main()
