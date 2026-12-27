"""Tests for faultlog_merge.py (row-by-row merge of docs/qa/test-faults.jsonl)."""
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import faultlog_merge as M  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))


def row(i, lock="owed:R-1"):
    return '{"id": "TF-%d", "lock": "%s"}' % (i, lock)


def text(*lines):
    return "\n".join(lines) + "\n"


class Merge(unittest.TestCase):
    def test_edits_to_next_door_rows_merge_clean(self):
        # The 21 Dec case: ours (main) changed TF-196 and added TF-200; theirs (the robot commit) changed TF-192.
        base = text(row(192), row(196))
        ours = text(row(192), row(196, "abc1234"), row(200))
        theirs = text(row(192, "def5678"), row(196))
        out, bad = M.merge(base, ours, theirs)
        self.assertEqual(bad, [])
        self.assertEqual(out, text(row(192, "def5678"), row(196, "abc1234"), row(200)))

    def test_rows_added_on_both_sides_are_all_kept(self):
        out, bad = M.merge(text(row(1)), text(row(1), row(2)), text(row(1), row(3)))
        self.assertEqual((out, bad), (text(row(1), row(2), row(3)), []))

    def test_same_id_added_twice_with_different_text_is_a_conflict(self):
        _, bad = M.merge(text(row(1)), text(row(1), row(2, "a")), text(row(1), row(2, "b")))
        self.assertEqual(bad, ["TF-2"])

    def test_same_row_changed_both_ways_is_a_conflict(self):
        _, bad = M.merge(text(row(1)), text(row(1, "aaaaaaa")), text(row(1, "bbbbbbb")))
        self.assertEqual(bad, ["TF-1"])

    def test_same_change_on_both_sides_is_clean(self):
        out, bad = M.merge(text(row(1)), text(row(1, "aaaaaaa")), text(row(1, "aaaaaaa")))
        self.assertEqual((out, bad), (text(row(1, "aaaaaaa")), []))

    def test_removed_on_one_side_unchanged_on_other_is_removed(self):
        out, bad = M.merge(text(row(1), row(2)), text(row(1)), text(row(1), row(2)))
        self.assertEqual((out, bad), (text(row(1)), []))


class RealGit(unittest.TestCase):
    """A real git rebase in a temp repo: line merge conflicts, the driver merges clean."""

    def run_git(self, d, *a):
        return subprocess.run(["git", "-C", d] + list(a), capture_output=True, text=True)

    def rebase(self, use_driver):
        d = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, d, True)
        g = lambda *a: self.run_git(d, *a)
        g("init", "-q", "-b", "main")
        g("config", "user.email", "t@t")
        g("config", "user.name", "t")
        g("config", "commit.gpgsign", "false")
        p = os.path.join(d, "faults.jsonl")  # a temp file; the driver does not care about the path
        w = lambda s: open(p, "w", newline="\n").write(s)
        with open(os.path.join(d, ".gitattributes"), "w", newline="\n") as f:
            f.write("faults.jsonl merge=faultlog\n")
        w(text(row(192), row(196)))
        g("add", "-A")
        g("commit", "-qm", "base")
        g("checkout", "-qb", "land/x")
        w(text(row(192, "def5678"), row(196)))
        g("commit", "-qam", "robot: lock ids follow")
        g("checkout", "-q", "main")
        w(text(row(192), row(196, "abc1234"), row(200)))
        g("commit", "-qam", "main moves")
        if use_driver:
            g("config", "merge.faultlog.driver",
              '"%s" "%s" %%O %%A %%B' % (sys.executable.replace("\\", "/"),
                                         os.path.join(HERE, "faultlog_merge.py").replace("\\", "/")))
        g("checkout", "-q", "land/x")
        r = g("rebase", "-q", "main")
        return r.returncode, open(p).read()

    def test_without_driver_git_conflicts(self):
        code, _ = self.rebase(False)
        self.assertNotEqual(code, 0)

    def test_with_driver_rebase_is_clean(self):
        code, out = self.rebase(True)
        self.assertEqual(code, 0)
        self.assertEqual(out, text(row(192, "def5678"), row(196, "abc1234"), row(200)))


class Wiring(unittest.TestCase):
    def test_attribute_and_robot_config_are_set(self):
        root = os.path.dirname(os.path.dirname(HERE))
        attrs = open(os.path.join(root, ".gitattributes"), encoding="utf-8").read()
        self.assertIn("docs/qa/test-faults.jsonl merge=faultlog", attrs)
        self.assertIn("docs/TIME-LOST/time-lost-to-faulty-tests.md merge=union", attrs)
        land = open(os.path.join(root, ".github", "workflows", "land.yml"), encoding="utf-8").read()
        self.assertIn("merge.faultlog.driver", land)


if __name__ == "__main__":
    unittest.main()
