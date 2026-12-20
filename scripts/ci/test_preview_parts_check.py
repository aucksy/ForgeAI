"""R-1099 / TF-189: tests for preview_parts_check.py (standard library only, no network, no git; seconds).

Run: python scripts/ci/test_preview_parts_check.py  (preview.yml runs it in its self-tests step)."""
import sys
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import preview_parts_check as P  # noqa: E402

HEAD = "a" * 40
OLD = "b" * 40
WF = ".github/workflows/qa-device.yml"


def run(rid, title, sha=HEAD, conclusion="success", status="completed", path=WF):
    return {"id": rid, "display_title": title, "head_sha": sha, "conclusion": conclusion, "status": status,
            "path": path}


class Titles(unittest.TestCase):
    def test_whole_runs_cover_every_part(self):
        for t in ("Device QA (Android emulator)", "Device QA (owner phone, api 34)",
                  "Device QA (Android emulator) [land f70c296eb587]", "Device QA (Android emulator, + uat)"):
            self.assertIs(P.parts_of_title(t), P.WHOLE, t)

    def test_partial_runs_name_their_parts(self):
        self.assertEqual(P.parts_of_title("Device QA (partial ulabtab,ulab1b,ulab1bt noaffected, api 34, profile owner)"),
                         {"ulabtab", "ulab1b", "ulab1bt", "noaffected"})
        self.assertEqual(P.parts_of_title("Device QA (partial a,b,c, api 34, profile default, env font=1.3)"),
                         {"a", "b", "c"})
        self.assertIs(P.parts_of_title("Device QA (partial whole run, api 35, profile default)"), P.WHOLE)

    def test_other_titles_prove_nothing(self):
        self.assertEqual(P.parts_of_title("Something else"), set())


class Decide(unittest.TestCase):
    def check(self, parts, runs, broad=(), tried=None):
        return P.decide(HEAD, parts, list(broad), runs, tried or [])

    def test_no_parts_is_ok(self):
        code, line = self.check([], [])
        self.assertEqual(code, 0)
        self.assertIn("no phone part reads this change", line)

    def test_a_whole_run_proves_every_part(self):
        code, line = self.check(["a", "b", "u203"], [run(11, "Device QA (owner phone, api 34)")])
        self.assertEqual(code, 0)
        self.assertEqual(line, "preview parts check: ok (3 parts proven by runs 11)")

    def test_a_missing_part_is_refused_by_name(self):
        code, line = self.check(["a", "u203"], [run(12, "Device QA (partial a, api 34, profile owner)")])
        self.assertEqual(code, 10)
        self.assertTrue(line.startswith("No test app link:"), line)
        self.assertIn(HEAD[:12], line)
        self.assertIn(": u203.", line)
        self.assertIn("Preview tried in:", line)

    def test_partial_runs_add_up(self):
        runs = [run(13, "Device QA (partial a,b, api 34, profile owner)"),
                run(14, "Device QA (partial u203 noaffected, api 34, profile owner)")]
        code, line = self.check(["a", "b", "u203"], runs)
        self.assertEqual(code, 0, line)
        self.assertIn("runs 13, 14", line)

    def test_red_running_and_other_commit_runs_prove_nothing(self):
        runs = [run(15, "Device QA (owner phone, api 34)", conclusion="failure"),
                run(16, "Device QA (owner phone, api 34)", status="in_progress", conclusion=None),
                run(17, "Device QA (owner phone, api 34)", sha=OLD),
                run(18, "Device QA (owner phone, api 34)", path=".github/workflows/qa-tryout.yml")]
        code, line = self.check(["a"], runs)
        self.assertEqual(code, 10)
        self.assertIn(": a.", line)

    def test_a_broad_change_needs_a_whole_run(self):
        code, line = self.check([], [run(19, "Device QA (partial a, api 34, profile owner)")],
                                broad=["components/ui/Text.tsx (its words are in 40 flows)"])
        self.assertEqual(code, 10)
        self.assertIn("the whole round", line)
        code, _ = self.check([], [run(20, "Device QA (owner phone, api 34)")], broad=["x"])
        self.assertEqual(code, 0)

    def test_only_a_default_profile_green_run_is_refused(self):
        # Main chat, 21 Dec: TF-111 and the cut-off "Keep going" failed only at his phone size. A green run on the
        # default profile alone must not hand out a link.
        runs = [run(22, "Device QA (Android emulator)"),
                run(23, "Device QA (partial a, api 34, profile default)"),
                run(24, "Device QA (partial whole run, api 35, profile default)")]
        code, line = self.check(["a"], runs)
        self.assertEqual(code, 10)
        self.assertIn("owner", line)
        code, _ = self.check(["a"], runs + [run(25, "Device QA (partial a, api 34, profile owner, env font=1.3)")])
        self.assertEqual(code, 0)

    def test_a_named_run_on_an_ancestor_with_the_same_app_counts(self):
        code, line = self.check(["a"], [], tried=[run(21, "Device QA (partial a, api 34, profile owner)", sha=OLD)])
        self.assertEqual(code, 0, line)
        self.assertIn("21", line)


class TriedLine(unittest.TestCase):
    def test_reads_ids_from_the_tip_message(self):
        msg = "Fix words\n\nPreview tried in: 50655215015, 50672288770\nCo-Authored-By: x"
        self.assertEqual(P.tried_ids(msg), ["50655215015", "50672288770"])
        self.assertEqual(P.tried_ids("no line here"), [])

    def test_a_named_run_must_be_an_ancestor_with_the_same_app_and_tests(self):
        good = run(30, "Device QA (owner phone, api 34)", sha=OLD)
        with mock.patch.object(P, "is_ancestor", return_value=True), \
                mock.patch.object(P, "same_tree", return_value=True):
            self.assertTrue(P.tried_run_counts(good, HEAD))
        with mock.patch.object(P, "is_ancestor", return_value=False), \
                mock.patch.object(P, "same_tree", return_value=True):
            self.assertFalse(P.tried_run_counts(good, HEAD))
        with mock.patch.object(P, "is_ancestor", return_value=True), \
                mock.patch.object(P, "same_tree", return_value=False):
            self.assertFalse(P.tried_run_counts(good, HEAD))
        bad = run(31, "Device QA (owner phone, api 34)", sha=OLD, conclusion="failure")
        with mock.patch.object(P, "is_ancestor", return_value=True), \
                mock.patch.object(P, "same_tree", return_value=True):
            self.assertFalse(P.tried_run_counts(bad, HEAD))


class Main(unittest.TestCase):
    def patches(self, rep, runs_or_error, msg=""):
        def gh(*args):
            if isinstance(runs_or_error, Exception):
                raise runs_or_error
            return {"workflow_runs": runs_or_error}
        return [mock.patch.object(P, "head_and_base", return_value=(HEAD, OLD)),
                mock.patch.object(P, "needed", return_value=rep),
                mock.patch.object(P, "gh_json", side_effect=gh),
                mock.patch.object(P, "tip_message", return_value=msg)]

    def go(self, rep, runs_or_error, msg=""):
        ps = self.patches(rep, runs_or_error, msg)
        for p in ps:
            p.start()
        try:
            with mock.patch("builtins.print") as out:
                code = P.main([])
            return code, " ".join(str(c.args[0]) for c in out.call_args_list)
        finally:
            for p in ps:
                p.stop()

    def test_ok_when_proven(self):
        code, text = self.go({"parts": ["a"], "broad": []}, [run(40, "Device QA (owner phone, api 34) [land f70c296eb587]")])
        self.assertEqual(code, 0)
        self.assertIn("ok (1 parts proven by runs 40)", text)

    def test_refused_when_a_part_has_no_green_run(self):
        code, text = self.go({"parts": ["a", "b"], "broad": []}, [run(41, "Device QA (partial a, api 34, profile owner)")])
        self.assertEqual(code, 10)
        self.assertIn(": b.", text)

    def test_no_parts_does_not_read_github(self):
        code, text = self.go({"parts": [], "broad": []}, RuntimeError("must not be called"))
        self.assertEqual(code, 0)
        self.assertIn("no phone part reads this change", text)

    def test_github_error_fails_open_with_a_warning(self):
        code, text = self.go({"parts": ["a"], "broad": []}, RuntimeError("HTTP 502"))
        self.assertEqual(code, 0)
        self.assertIn("::warning::", text)
        self.assertIn("GitHub could not be read", text)

    def test_no_base_fails_open(self):
        with mock.patch.object(P, "head_and_base", return_value=(HEAD, "")), \
                mock.patch("builtins.print") as out:
            code = P.main([])
        self.assertEqual(code, 0)
        self.assertIn("::warning::", " ".join(str(c.args[0]) for c in out.call_args_list))


if __name__ == "__main__":
    unittest.main()
