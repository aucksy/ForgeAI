"""Faulty versions (R-1099 12a A4.5; task 4.4): a new or changed test version that went red as a test fault (WRONG
TEST) is kept in the try-out store, so the gate refuses it until the test changes and has a clean round. An old main
flow's wrong-test red, an APP BUG and a try-out round record nothing. A temp git repo with a local bare remote;
seconds, no network.
"""
import contextlib
import io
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

import faulty_versions as FV  # noqa: E402
import tryout_results as TR  # noqa: E402

FLOW = "apps/mobile/qa/uat-rel-f438a-pick.yaml"
OLD = "apps/mobile/qa/uat-old.yaml"
IOS = ".maestro/ios/ios-r1023-quiet-join.yaml"
RUNNER = ("#!/bin/bash\nif qa_runs u705; then\n  maestro test $QA_DIR/uat-old.yaml\nfi\n"
          "if qa_runs uf438a; then\n  maestro test $QA_DIR/uat-rel-f438a-pick.yaml\nfi\n")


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


class Faulty(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.remote = os.path.join(self.tmp, "remote.git")
        self.root = os.path.join(self.tmp, "work")
        git(self.tmp, "init", "-q", "--bare", self.remote)
        git(self.tmp, "init", "-q", "-b", "main", self.root)
        for k, v in (("user.email", "t@example.com"), ("user.name", "t"), ("core.autocrlf", "false")):
            git(self.root, "config", k, v)
        git(self.root, "remote", "add", "origin", self.remote)
        write(self.root, "apps/mobile/qa/run-device-qa.sh", RUNNER)
        write(self.root, OLD, "appId: com.mettleup.app\n---\n- launchApp\n")
        git(self.root, "add", "-A")
        git(self.root, "commit", "-q", "-m", "main")
        git(self.root, "push", "-q", "origin", "main")
        write(self.root, FLOW, "appId: com.mettleup.app\n---\n- tapOn: Up next\n")
        write(self.root, IOS, "appId: com.mettleup.app\n---\n- launchApp\n")
        git(self.root, "add", "-A")
        git(self.root, "commit", "-q", "-m", "branch")
        self.sha = git(self.root, "rev-parse", "HEAD")

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def labels(self, *rows):
        p = os.path.join(self.tmp, "labels.json")
        with open(p, "w", encoding="utf-8") as f:
            json.dump({"rows": list(rows), "info": [], "flaky": [], "resets": 0}, f)
        return p

    def run_record(self, *rows, tryout=False):
        out = io.StringIO()
        argv = ["faulty_versions.py", "record", "--labels", self.labels(*rows), "--sha", self.sha, "--run",
                "50275887354"] + (["--tryout"] if tryout else [])
        with contextlib.redirect_stdout(out):
            rc = FV.main(argv, root=self.root)
        return rc, out.getvalue()

    def faulty(self):
        try:
            return TR.load_records("faulty", root=self.root)
        except RuntimeError:
            return []  # no store branch yet: nothing was recorded

    def blob(self, path):
        return git(self.root, "rev-parse", f"{self.sha}:{path}")[:12]

    def test_a_wrong_test_on_a_new_flow_records_it(self):
        rc, out = self.run_record({"label": "WRONG TEST", "flow": "part-uf438a", "where": "part-uf438a",
                                   "why": "Element not found: Text Up next", "shard": "s3"})
        self.assertEqual(rc, 0)
        self.assertIn(f"faulty version recorded: {FLOW}@{self.blob(FLOW)} (run 50275887354)", out)
        recs = self.faulty()
        self.assertEqual([(r["test"], r["blob"], r["run_id"], r["label"]) for r in recs],
                         [(FLOW, self.blob(FLOW), 50275887354, "WRONG TEST")])

    def test_an_old_main_flow_records_nothing(self):
        rc, out = self.run_record({"label": "WRONG TEST", "flow": "part-u705", "where": "part-u705",
                                   "why": "Element not found: Text Home"})
        self.assertEqual(rc, 0)
        self.assertNotIn("faulty version recorded", out)
        self.assertEqual(self.faulty(), [])

    def test_an_app_bug_records_nothing(self):
        rc, out = self.run_record({"label": "APP BUG", "flow": "part-uf438a", "where": "part-uf438a",
                                   "why": "FATAL EXCEPTION"})
        self.assertEqual(rc, 0)
        self.assertEqual(self.faulty(), [])

    def test_a_try_out_run_records_nothing(self):
        rc, out = self.run_record({"label": "WRONG TEST", "flow": "part-uf438a", "where": "part-uf438a",
                                   "why": "x"}, tryout=True)
        self.assertEqual((rc, out.strip()), (0, "try-out run: no faulty version recorded"))
        self.assertEqual(self.faulty(), [])

    def test_an_iphone_flow_records_its_file(self):
        rc, out = self.run_record({"label": "WRONG TEST", "flow": "ios-r1023-quiet-join", "where": "ios-out",
                                   "why": "Element not found: Id quiet-join"})
        self.assertIn(f"faulty version recorded: {IOS}@{self.blob(IOS)} (run 50275887354)", out)
        self.assertEqual([r["test"] for r in self.faulty()], [IOS])

    def test_blob_prints_12_lower_case_hex(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            rc = FV.main(["faulty_versions.py", "blob", FLOW, "--sha", self.sha], root=self.root)
        self.assertEqual(rc, 0)
        self.assertRegex(out.getvalue().strip(), r"^" + re.escape(FLOW) + r"@[0-9a-f]{12}$")
        self.assertEqual(out.getvalue().strip(), f"{FLOW}@{self.blob(FLOW)}")


class Words(unittest.TestCase):
    def test_the_quoted_word_or_id_of_a_why_line(self):
        self.assertEqual(FV.quoted("Element not found: Id body-part-next"), ("id", "body-part-next"))
        self.assertEqual(FV.quoted("Element not found: Text ^Back$ above 'Tap each'"), ("text", "Back"))
        self.assertEqual(FV.quoted("Element not found: Text Up next"), ("text", "Up next"))
        self.assertIsNone(FV.quoted("FATAL EXCEPTION"))


if __name__ == "__main__":
    unittest.main()
