"""R-1099 faster-release-check D16: the items of a release, their own tests and their open bugs (card_ready.py)."""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import card_ready as c  # noqa: E402

QA = "apps/mobile/qa/"
A, B, C, D = "a" * 40, "b" * 40, "c" * 40, "d" * 40


class FakeFlows:
    direct = {}
    conditions = {"xc-2z-new.yaml": {"C2z"}}
    ran = {"uat-rel-r1-chart.yaml": ({"u1"}, set(), False, True), "xj-6-pay.yaml": (set(), set(), True, True),
           "ios-r2.yaml": (set(), {"ios-r2"}, False, True), "sub-open.yaml": (set(), set(), False, True),
           "elsewhere.yaml": (set(), set(), False, True), "xc-2z-new.yaml": (set(), set(), False, True)}

    def callers(self, name):
        return {"x.yaml"} if name.startswith("sub-") else set()

    def of(self, path):
        return self.ran.get(path.rsplit("/", 1)[-1], (set(), set(), False, False))


def bug(**k):
    return {"id": "TF-900", "date": "2026-12-24", "verdict": "APP_BUG", "fix": "open:R-1", "signature": "s", "what": "w",
            **k}


def item(files, rows=(), card=None, new=lambda p: False):
    return c.item_of("R-1", card if card is not None else {"title": "Chart fix", "findings": ["F12 (the chart)"]},
                     [QA + f for f in files], list(rows), FakeFlows(), exists=lambda p: "gone" not in p, new=new)


class Items(unittest.TestCase):
    def test_own_flow_gives_its_part_and_a_shared_step_file_gives_none(self):
        i = item(["uat-rel-r1-chart.yaml", "sub-open.yaml", "gone.yaml", "scrollable-screens.yaml",
                  "tryout-samples/bad.yaml"])
        self.assertEqual(i, {"id": "R-1", "title": "Chart fix", "parts": {"u1"}, "journeys": False, "ios": set(),
                             "conditions": set(), "bugs": [], "problem": None})

    def test_journeys_and_iphone_names(self):
        i = item(["xj-6-pay.yaml", "ios-r2.yaml"])
        self.assertTrue(i["journeys"])
        self.assertEqual(i["ios"], {"ios-r2"})
        i = c.item_of("R-1", {}, ["apps/dashboard/e2e-live/xj-orders.live.mjs"], [], FakeFlows())
        self.assertTrue(i["journeys"])

    def test_a_flow_nothing_runs_blocks(self):
        self.assertIn("no test run includes its test lost.yaml", item(["lost.yaml"])["problem"])

    def test_a_new_flow_outside_the_release_check_blocks_an_old_one_does_not(self):
        self.assertIn("elsewhere.yaml", item(["elsewhere.yaml"], new=lambda p: True)["problem"])
        self.assertIsNone(item(["elsewhere.yaml"])["problem"])

    def test_open_bug_that_names_the_card_or_its_tracker_row_blocks(self):
        i = item([], [bug(), bug(id="TF-901", fix="open:F12"), bug(id="TF-902", fix="open:R-11"),
                      bug(id="TF-903", fix="open:F123")])
        self.assertEqual(i["bugs"], ["TF-900", "TF-901"])
        self.assertIn("TF-900, TF-901", i["problem"])

    def test_a_number_only_in_the_story_of_a_bug_is_not_the_items_bug(self):
        rows = [bug(fix="abc1234", what="found in the F12 chat, beside R-1"),
                bug(id="TF-904", fix="abc1234", what="w", _subject="R-1 chart: the fix")]
        self.assertEqual(item([], rows)["bugs"], ["TF-904"])

    def test_a_sweep_keeps_only_the_cards_own_tests(self):
        class Many(FakeFlows):
            def of(self, path):
                n = path.rsplit("/", 1)[-1]
                return ({"u1"} if "-r1-" in n else {"p" + n}, set(), False, True)
        run = lambda k: c.item_of("R-1", {"title": "T"}, [QA + "uat-rel-r1-a.yaml", QA + "fresh.yaml"] + [  # noqa: E731
            QA + f"old{i}.yaml" for i in range(k)], [], Many(), exists=lambda p: True, new=lambda p: "fresh" in p)
        self.assertEqual(run(40)["parts"], {"u1", "pfresh.yaml"})
        self.assertIn("40 other parts", run(40)["title"])
        self.assertEqual(len(run(10)["parts"]), 12)  # a normal card: every test it edited counts
        self.assertEqual(run(10)["title"], "T")

    def test_a_new_test_of_the_phone_conditions_gives_the_item_that_condition(self):
        i = item(["xc-2z-new.yaml"], new=lambda p: True)
        self.assertEqual((i["conditions"], i["problem"]), ({"C2z"}, None))
        self.assertEqual(item(["xc-2z-new.yaml"])["conditions"], set())

    def test_the_real_runner_names_its_conditions(self):
        with open(os.path.join(c.ROOT, QA, "run-conditions.sh"), encoding="utf-8") as fh:
            got = c.conditions_in(fh.read())
        want = {"xc-2e-checkin-stalled": "C2e", "xc-2e-checkin-back": "C2e", "xc-2f-howto-stalled": "C2f"} | {
            f"xc-2g-{n}": "C2g" for n in ("open", "other-gym", "no-gym", "next-day")}
        self.assertEqual({n: got.get(n + ".yaml") for n in want}, {n: {p} for n, p in want.items()})

    def test_unreadable_card_blocks(self):
        i = c.item_of("R-1", None, [], [], FakeFlows())
        self.assertIn("could not be read", i["problem"])


class Reverts(unittest.TestCase):
    def test_a_reverted_commit_and_its_revert_go_out(self):
        commits = [(B, f'Revert "R-1 x"\n\nThis reverts commit {A}.', ["apps/x.ts"]), (A, "R-1 x", ["apps/x.ts"])]
        self.assertEqual(c.live_commits(commits), [])

    def test_a_revert_of_a_revert_brings_it_back(self):
        commits = [(C, f"Revert\n\nThis reverts commit {B}.", []), (B, f"Revert\n\nThis reverts commit {A}.", []),
                   (A, "R-1 x", [])]
        self.assertEqual([x[0] for x in c.live_commits(commits)], [A])

    def test_a_revert_of_older_code_stays(self):
        commits = [(B, f"R-1 Revert\n\nThis reverts commit {D}.", [])]
        self.assertEqual(c.live_commits(commits), commits)


class StillABug(unittest.TestCase):
    def test_bug_in(self):
        no, yes = (lambda r, s: False), (lambda r, s: True)
        self.assertTrue(c.bug_in(bug(), A, no))
        self.assertTrue(c.bug_in(bug(fix=None), A, no))
        self.assertTrue(c.bug_in(bug(fix="1234567"), A, no))
        self.assertFalse(c.bug_in(bug(fix="1234567"), A, yes))
        self.assertTrue(c.bug_in(bug(fix="1234567", date="2026-12-19"), A, no))  # TF-161: any date, its fix is not in it
        self.assertFalse(c.bug_in(bug(fix="none yet: hold/x is parked"), A, no))
        self.assertFalse(c.bug_in(bug(verdict="WRONG_TEST"), A, no))

    def test_fixed_in_finds_a_cherry_picked_copy(self):
        no = lambda a, b: False  # noqa: E731
        self.assertTrue(c.fixed_in(bug(fix="1234567"), A, no, lambda f, s: True))
        self.assertFalse(c.fixed_in(bug(fix="1234567"), A, no, lambda f, s: False))
        self.assertFalse(c.fixed_in(bug(), A, no, lambda f, s: True))

    def test_patch_in_reads_real_commits(self):
        """TF-246: the iPhone build of 0.86.0 holds the fix as a cherry-pick with another commit id."""
        import subprocess
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            def git(*a):
                got = subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t", "-c", "core.autocrlf=false", *a],
                                     cwd=d, capture_output=True, text=True, check=True)
                return got.stdout.strip()

            def commit(name, text):
                with open(os.path.join(d, name), "w", encoding="utf-8") as f:
                    f.write(text)
                git("add", name)
                git("commit", "-qm", "R-1 same words")
                return git("rev-parse", "HEAD")
            git("init", "-q")
            commit("a.txt", "one\n")
            git("branch", "build")
            fix = commit("a.txt", "two\n")
            git("checkout", "-q", "build")
            other = commit("a.txt", "one\nthree\n")
            commit("a.txt", "one\n")
            commit("b.txt", "x\n")
            git("cherry-pick", fix)
            for name, value in (("ROOT", d),):
                self.addCleanup(setattr, c, name, getattr(c, name))
                setattr(c, name, value)
            head = git("rev-parse", "HEAD")
            self.assertNotEqual(head, fix)
            self.assertTrue(c.fixed_in({"fix": fix}, head))
            self.assertFalse(c.fixed_in({"fix": fix}, other), "the same subject is not the same change")
            self.assertFalse(c.fixed_in({"fix": "1234567"}, head), "an unknown commit is not fixed")


class RealRunner(unittest.TestCase):
    """The maps on the real scripts: they must keep finding the parts flows_to_check.part_map cannot see."""

    @classmethod
    def setUpClass(cls):
        cls.f = c.Flows()

    def test_parts(self):
        for name, want in (("brand-theme.yaml", {"br"}), ("uat-f3.yaml", {"uf"}), ("j3-end.yaml", {"j3"}),
                           ("uat-rel-r482-f-setting-off.yaml", {"u482"}), ("uat-rel-r917-a-welcome-join.yaml", {"u917", "u1014", "u1208d"})):
            self.assertEqual(self.f.of(QA + name)[0], want, name)

    def test_a_part_that_no_round_names_is_not_asked_again_each_release(self):
        import release_scope as rs
        names = {"u15", "ugym", "u336", "unight", "ulab1b", "u1014"}
        self.assertEqual(rs.in_round(names), {"uatc", "u1014"})
        self.assertEqual(rs.in_round(names, own=True), {"uatc", "u1014", "unight", "ulab1b"})

    def test_shared_tools_and_iphone(self):
        self.assertEqual(self.f.of(QA + "sub-start-blank.yaml"), (set(), set(), False, True))
        self.assertEqual(self.f.of(QA + "gate-demo.yaml")[0], set())
        self.assertEqual(self.f.of(".maestro/ios/f438b-routine.yaml")[1], {"ios-r899-plus"})
        self.assertEqual(self.f.of(QA + "ios-r950-not-on-list.yaml")[1], {"ios-r950"})
        self.assertTrue(self.f.of(QA + "xj-6-relaunch.yaml")[2])

    def test_a_step_file_of_the_iphone_flows_and_a_flow_of_the_release_run_are_run(self):
        """Review of 23 Dec 2026, finding 2: R-1099 was blocked for ever by plus-sub-open-plan and update-proof-save."""
        for name in ("plus-sub-open-plan.yaml", "plus-sub-buy.yaml", "apple-signin-close.yaml"):
            self.assertEqual(self.f.of(".maestro/ios/" + name), (set(), {"ios-r899-plus"}, False, True), name)
        for name in ("update-proof-save.yaml", "update-proof-read.yaml"):
            i = c.item_of("R-1099", {"title": "t"}, [QA + name], [], self.f, new=lambda p: True)
            self.assertIsNone(i["problem"], name)

    def test_no_flow_of_today_is_lost(self):
        for name in ("store-b.yaml", "watchlock-p3.yaml", "xc-1-old-seed.yaml"):
            self.assertTrue(self.f.of(QA + name)[3], name)
        for name in ("no-such-flow.yaml", "xc-4e-late-tap.yaml"):  # the second is in a list of a script, nothing runs it
            self.assertFalse(self.f.of(QA + name)[3], name)

    def test_the_flow_of_a_switched_off_page_is_no_lost_test(self):
        """26 Dec 2026: R-1112 changed words in it. Only this flow; each name here stands on the allow-list too."""
        import json
        with open(os.path.join(c.ROOT, "scripts", "ci", "whole-run-allowlist.json"), encoding="utf-8") as fh:
            why = json.load(fh)["flows"]
        self.assertEqual(c.PAGE_IS_OFF, {"uat-rel-f59-ready.yaml"})
        for name in c.PAGE_IS_OFF:
            self.assertIn("switched the feature off", why[name], name)
            i = c.item_of("R-1112", {"title": "t"}, [QA + name], [], self.f, new=lambda p: False)
            self.assertIsNone(i["problem"], name)
            i = c.item_of("R-1112", {"title": "t"}, [QA + name], [], self.f, new=lambda p: True)
            self.assertIn(name, i["problem"])


if __name__ == "__main__":
    unittest.main()
