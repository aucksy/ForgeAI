"""No automatic second try for a new or changed test (R-1099 12a A4.6, task 4.10): new_flows.py names them.

A temp git repo stands in for the branch (its own origin/main ref); the part map and the callers are handed in, so
the test reads only git's real diff. Seconds, no network.
"""
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import new_flows  # noqa: E402

PMAP = {"uat-f438-new.yaml": {"uf438a"}, "uat-old.yaml": {"u100"}, "uat-caller.yaml": {"u200"},
        "uat-caller2.yaml": {"u201"}, "sub-login.yaml": {"u200", "u201"}}
CALLERS = {"sub-login.yaml": {"uat-caller.yaml", "uat-caller2.yaml"}}


def git(cwd, *args):
    return subprocess.run(["git", *args], cwd=cwd, capture_output=True, text=True, check=True).stdout


class TempRepo(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        git(self.dir, "init", "-q", "-b", "main")
        git(self.dir, "config", "user.email", "t@example.com")
        git(self.dir, "config", "user.name", "t")
        git(self.dir, "config", "core.autocrlf", "false")
        self.write("apps/mobile/qa/uat-old.yaml", "appId: x\n---\n- tapOn: Old\n")
        self.write("apps/mobile/qa/sub-login.yaml", "appId: x\n---\n- tapOn: Sign in\n")
        self.write(".maestro/ios/ios-old.yaml", "appId: x\n---\n- tapOn: Old\n")
        git(self.dir, "add", ".")
        git(self.dir, "commit", "-q", "-m", "base")
        git(self.dir, "update-ref", "refs/remotes/origin/main", "HEAD")
        git(self.dir, "checkout", "-q", "-b", "land/x")

    def tearDown(self):
        shutil.rmtree(self.dir, ignore_errors=True)

    def write(self, rel, body):
        p = os.path.join(self.dir, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8", newline="\n") as f:
            f.write(body)

    def commit(self):
        git(self.dir, "add", ".")
        git(self.dir, "commit", "-q", "-m", "change")

    def android(self):
        return new_flows.android_parts(new_flows.name_status(self.dir), PMAP, lambda n: CALLERS.get(n, set()))

    def test_an_added_flows_part_is_printed(self):
        self.write("apps/mobile/qa/uat-f438-new.yaml", "appId: x\n---\n- tapOn: New\n")
        self.commit()
        self.assertEqual(self.android(), ["uf438a"])

    def test_a_changed_sub_flow_prints_its_callers_parts(self):
        self.write("apps/mobile/qa/sub-login.yaml", "appId: x\n---\n- tapOn: Sign in now\n")
        self.commit()
        self.assertEqual(self.android(), ["u200", "u201"])

    def test_a_deleted_flow_and_other_files_print_nothing(self):
        os.remove(os.path.join(self.dir, "apps/mobile/qa/uat-old.yaml"))
        self.write("apps/mobile/src/x.ts", "export const x = 1;\n")
        self.commit()
        self.assertEqual(self.android(), [])

    def test_ios_prints_the_stems_of_added_and_changed_flows_and_the_planned_ones(self):
        self.write(".maestro/ios/ios-r1023-quiet-join.yaml", "appId: x\n---\n- tapOn: Join\n")
        self.write(".maestro/ios/ios-old.yaml", "appId: x\n---\n- tapOn: Old two\n")
        self.commit()
        got = new_flows.ios_flows(new_flows.name_status(self.dir), [".maestro/ios/ios-affected.yaml"])
        self.assertEqual(got, ["ios-affected", "ios-old", "ios-r1023-quiet-join"])

    def test_main_prints_an_empty_line(self):
        git(self.dir, "checkout", "-q", "main")
        self.assertEqual(new_flows.name_status(self.dir), "")
        self.assertEqual(new_flows.android_parts("", PMAP, lambda n: CALLERS.get(n, set())), [])
        self.assertEqual(new_flows.ios_flows("", []), [])
        r = subprocess.run([sys.executable, os.path.join(HERE, "new_flows.py"), "--android", "--root", self.dir],
                           capture_output=True, text=True)
        self.assertEqual((r.returncode, r.stdout), (0, "\n"), r.stderr)
        r = subprocess.run([sys.executable, os.path.join(HERE, "new_flows.py"), "--ios", "--root", self.dir],
                           capture_output=True, text=True)
        self.assertEqual((r.returncode, r.stdout), (0, "\n"), r.stderr)


if __name__ == "__main__":
    unittest.main()
