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


def run(rid, title, sha=HEAD, conclusion="success", status="completed", path=WF, at="10"):
    return {"id": rid, "display_title": title, "head_sha": sha, "conclusion": conclusion, "status": status,
            "path": path, "created_at": f"2026-12-25T{at}:00:00Z"}


class Old:
    """land.OldRuns as a table: the flows that changed since a run, and what each run says of its parts."""
    def __init__(self, states, hit=(), other_app=(), unknown=()):
        self.states, self.hit, self.other_app, self.unknown = states, set(hit), other_app, unknown

    def same(self, r):
        return r["id"] not in self.other_app

    def changed(self, r, lane, parts):
        return (None, "no part is known") if r["id"] in self.unknown else (self.hit & set(parts), "")

    def read(self, r, lane, parts):
        return self.states[r["id"]]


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
        # a run with its own phone setting (env) is not his phone either: the runner sets that size over his
        runs.append(run(25, "Device QA (partial a, api 34, profile owner, env font=1.0,width=411)"))
        self.assertEqual(self.check(["a"], runs)[0], 10)
        code, _ = self.check(["a"], runs + [run(26, "Device QA (partial a, api 34, profile owner)")])
        self.assertEqual(code, 0)

    def test_a_named_run_on_an_ancestor_with_the_same_app_counts(self):
        code, line = self.check(["a"], [], tried=[run(21, "Device QA (partial a, api 34, profile owner)", sha=OLD)])
        self.assertEqual(code, 0, line)
        self.assertIn("21", line)


class OnlyTheRedPartRunsAgain(unittest.TestCase):
    """R-1293. The real case: Preview round 51795406522 of 25 Dec 2026, a whole owner run, red only in c, d and f by a
    wrong test. After the repair of c only c, d and f ran; the other parts keep their green."""
    ROUND = run(1, "Device QA (owner phone, api 34)", sha=OLD, conclusion="failure", at="18")
    SAID = {"a": "green", "b": "green", "c": "red", "d": "red", "f": "red"}
    PARTS = ["a", "b", "c", "d", "f"]

    def kept(self, runs, need=None, **old):
        old.setdefault("states", {1: self.SAID})
        return P.kept_parts(need or self.PARTS, runs, Old(**old))

    def test_the_greens_of_a_red_round_count_and_the_reds_are_named(self):
        kept = self.kept([self.ROUND], hit=["c"])
        self.assertEqual(kept, {"a": 1, "b": 1})
        code, line = P.decide(HEAD, self.PARTS, [], [], [], kept)
        self.assertEqual(code, 10)
        self.assertIn(": c, d, f.", line)
        self.assertIn("--only c,d,f,noaffected ", line)

    def test_with_the_small_repair_run_the_link_goes_out(self):
        small = run(2, "Device QA (partial c,d,f,noaffected, api 34, profile owner)", at="23")
        kept = self.kept([self.ROUND, small], states={1: self.SAID, 2: dict.fromkeys("cdf", "green")})
        self.assertEqual(kept, {"a": 1, "b": 1, "c": 2, "d": 2, "f": 2})
        code, line = P.decide(HEAD, self.PARTS, [], [small], [], kept)
        self.assertEqual(code, 0, line)

    def test_the_newest_run_of_a_part_decides(self):
        later = run(3, "Device QA (partial a, api 34, profile owner)", conclusion="failure", at="22")
        self.assertEqual(self.kept([self.ROUND, later], states={1: self.SAID, 3: {"a": "red"}}), {"b": 1})
        going = run(4, "Device QA (partial b, api 34, profile owner)", status="in_progress", conclusion=None, at="22")
        self.assertEqual(self.kept([self.ROUND, going], states={1: self.SAID, 4: None}), {"a": 1})

    def test_another_app_another_phone_or_an_unknown_flow_keeps_nothing(self):
        self.assertEqual(self.kept([self.ROUND], other_app=[1]), {})
        self.assertEqual(self.kept([self.ROUND], unknown=[1]), {})
        self.assertEqual(self.kept([self.ROUND], states={1: None}), {})
        default = run(1, "Device QA (Android emulator)", sha=OLD)
        self.assertEqual(self.kept([default]), {})
        size = run(5, "Device QA (partial a, api 34, profile owner, env font=1.0,width=411)", at="22")
        self.assertEqual(self.kept([size], states={5: {"a": "green"}}), {})
        self.assertEqual(self.kept([self.ROUND, size], states={1: self.SAID, 5: {"a": "red"}}), {"a": 1, "b": 1})
        self.assertEqual(self.kept([{**self.ROUND, "path": ".github/workflows/qa-tryout.yml"}]), {})

    def test_a_broad_change_needs_every_part_of_the_round(self):
        whole = self.PARTS
        for kept, code in ((dict.fromkeys("abcdf", 1), 0), (dict.fromkeys("abcd", 1), 10)):
            got, line = P.decide(HEAD, ["a"], ["Text.tsx"], [], [], kept, whole)
            self.assertEqual(got, code, line)
        self.assertIn("the whole round: f.", line)
        self.assertEqual(P.decide(HEAD, ["a"], ["Text.tsx"], [], [], {"a": 1}, ())[0], 10)  # the round is not readable


class OlderProof(unittest.TestCase):
    """What older_proof hands to the readers: the branch's base and head, its own runs, the runs on the tip line."""
    def ask(self, broad):
        import land
        made, mine = [], run(7, "Device QA (partial a, api 34, profile owner)", sha=OLD)
        named = run(1234567, "Device QA (partial b, api 34, profile owner)", sha=OLD)

        class Reader(Old):
            def __init__(self, *args):
                super().__init__({7: {"a": "green"}, 1234567: {"b": "green"}})
                made.append(args)

            def round_of(self, sha):
                return {"b", "a", "c"} if sha == HEAD else None

        def gh(path):
            if path.endswith("/actions/runs/1234567"):
                return named
            assert "branch=preview%2Fx&" in path, path
            return {"workflow_runs": [mine]}
        said = mock.Mock(stdout="m" * 40 + "\n")
        with mock.patch.object(land, "OldRuns", Reader), mock.patch.object(P, "gh_json", side_effect=gh), \
                mock.patch.object(P, "git", return_value=said), \
                mock.patch.object(P, "tip_message", return_value="Preview tried in: 1234567"), \
                mock.patch.dict("os.environ", {"GITHUB_REF_NAME": "preview/x"}):
            got = P.older_proof(HEAD, "base", {"parts": ["a"], "broad": broad}, [])
        self.assertEqual(made, [("base", HEAD, "m" * 40, None, {})])
        return got

    def test_the_parts_that_are_needed_and_every_part_after_a_broad_change(self):
        self.assertEqual(self.ask([]), ({"a": 7}, ()))
        self.assertEqual(self.ask(["Text.tsx"]), ({"a": 7, "b": 1234567}, ["a", "b", "c"]))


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

    def go(self, rep, runs_or_error, msg="", older=({}, ())):
        ps = self.patches(rep, runs_or_error, msg) + [
            mock.patch.object(P, "older_proof", **({"side_effect": older} if isinstance(older, Exception)
                                                   else {"return_value": older}))]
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

    def test_the_greens_of_an_older_commit_are_added(self):
        small = [run(42, "Device QA (partial c, api 34, profile owner)")]
        code, text = self.go({"parts": ["a", "c"], "broad": []}, small, older=({"a": 41, "c": 42}, ()))
        self.assertEqual(code, 0, text)
        self.assertIn("runs 42, 41", text)
        # an older run that cannot be read is no proof, and no reason to let the link out either
        code, text = self.go({"parts": ["a", "c"], "broad": []}, small, older=RuntimeError("HTTP 502"))
        self.assertEqual(code, 10)
        self.assertIn(": a.", text)
        self.assertIn("::warning::", text)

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
