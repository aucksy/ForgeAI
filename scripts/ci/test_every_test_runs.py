"""R-1376 (audit D-49, a check that tests nothing): each test file of scripts/ is started by a workflow.

28 Dec 2026: 4 test files of the release tools and 3 of the tracker tools had never run in the cloud, and one of them was
red without anybody knowing. A new test file that no workflow starts fails here by its name.

Run: python3 -m unittest discover -s scripts/ci -p 'test_every_test_runs.py'
"""
import fnmatch
import glob
import os
import re
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))

# Not started on purpose: file -> why.
NOT_STARTED = {
    "scripts/test_owner_inbox_review.py": "it reads the owner's list of today (docs/review-approval.json), so the list and not "
                                          "the code can turn it red; the chat that builds the tracker page runs it by hand",
}
DISCOVER = re.compile(r"unittest\s+discover\s+-s\s+(\S+)\s+-p\s+'([^']+)'")
DIRECT = re.compile(r"python3?\s+(?:-\S+\s+)*(scripts/\S*test_\w+\.py)")


def started(text):
    """The test files (with * in them) that the lines of one workflow start. A comment starts nothing."""
    lines = "\n".join(line for line in text.splitlines() if not line.lstrip().startswith("#"))
    return [f"{folder.rstrip('/')}/{name}" for folder, name in DISCOVER.findall(lines)] + DIRECT.findall(lines)


def never_started(files, patterns):
    return sorted(f for f in files if not any(fnmatch.fnmatchcase(f, p) for p in patterns))


class EveryTestRuns(unittest.TestCase):
    def test_each_test_file_is_started_by_a_workflow(self):
        patterns = []
        for path in glob.glob(os.path.join(ROOT, ".github", "workflows", "*.yml")):
            with open(path, encoding="utf-8") as f:
                patterns += started(f.read())
        # Every folder under scripts/, so that a test in a new folder is seen too (scripts/audit was missed until 28 Dec).
        files = [os.path.relpath(p, ROOT).replace(os.sep, "/")
                 for p in glob.glob(os.path.join(ROOT, "scripts", "**", "test_*.py"), recursive=True)]
        self.assertGreater(len(files), 100, "the test files were not found")
        # test_faults.py is the tool of the fault list; its own test is test_test_faults.py.
        files.remove("scripts/ci/test_faults.py")
        self.assertEqual(never_started(files, patterns), sorted(NOT_STARTED),
                         "no workflow starts these test files (or NOT_STARTED names one that runs now)")

    def test_it_sees_a_file_that_nobody_starts(self):
        text = ("        run: |\n          python3 -m unittest discover -s scripts/ci -p 'test_r874_*.py'\n"
                "          # python3 -m unittest discover -s scripts/ci -p 'test_old.py'\n          python3 scripts/test_one.py\n")
        files = ["scripts/ci/test_r874_a.py", "scripts/ci/test_old.py", "scripts/test_one.py"]
        self.assertEqual(never_started(files, started(text)), ["scripts/ci/test_old.py"])


if __name__ == "__main__":
    unittest.main()
