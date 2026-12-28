"""R-1378 (owner, 28 Dec 2026, question 53): the desk-and-phone test always runs when the desk's money code changes."""
import os
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import land  # noqa: E402
import money_files as M  # noqa: E402

CRM = "apps/dashboard/src/crm/"
SELL = CRM + "ui/forms/SellMembershipSheet.tsx"


class TheList(unittest.TestCase):
    def test_each_name_in_the_list_is_there(self):
        """A renamed file would leave the list without a word, and its money without the test."""
        gone = [n for n in M.WHOLE + M.NOT_DESK if not os.path.exists(os.path.join(ROOT, n))]
        self.assertEqual(gone, [], "write the new name in scripts/ci/money_files.py")

    def test_each_file_that_the_money_test_drives_is_in_it(self):
        """J8: the desk sells a plan, sends the amount to the app, and the phone shows it."""
        for f in (SELL, CRM + "pay/SendToApp.tsx", CRM + "ui/forms/CollectPaymentSheet.tsx", CRM + "logic/money.ts",
                  "apps/mobile/src/shop/MembershipCard.tsx", "apps/mobile/src/shop/PayPanel.tsx",
                  "apps/mobile/src/shop/planRequest.ts", "apps/mobile/src/shop/PlanRequestPanel.tsx"):
            self.assertTrue(M.whole(f), f)

    def test_a_shared_file_counts_only_when_its_money_changes(self):
        store = CRM + "store.tsx"
        for line, want in (("  const dueNowP = totalDueP - paidP;", [store]), ("  return formatINR(x);", [store]),
                           ("  setTheme(dark);", []), ("  // priceP is the price", []), ("  const HTTP = 1; useMAP(P);", [])):
            self.assertEqual(M.money([store], lambda p: [line]), want, line)
        self.assertEqual(M.money([store], lambda p: None), [store], "lines that cannot be read count")

    def test_what_is_not_the_desks_money(self):
        every = ["supabase/migrations/0999_x.sql", "deploy/panel/billing.js", CRM + "demo/showcase.ts", CRM + "data/demo.ts", CRM + "lang/hinglish.ts",
                 CRM + "logic/payMettleUp.ts", CRM + "pay/payWords.test.ts", "apps/mobile/src/shop/gym.ts", "docs/x.md"]
        self.assertEqual(M.money(every, lambda p: ["amountP"]), [])

    def test_the_changed_lines_come_from_git(self):
        def g(*a):
            subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t", *a], check=True, capture_output=True)
        here = os.getcwd()
        with tempfile.TemporaryDirectory() as d:
            os.chdir(d)
            try:
                g("init", "-q")
                os.makedirs(CRM)
                for text in ("let a = 1;\nlet priceP = 5;\n", "let a = 2;\nlet priceP = 5;\n", "let a = 2;\n"):
                    with open(CRM + "store.tsx", "w", encoding="utf-8", newline="\n") as f:
                        f.write(text)
                    g("add", "-A")
                    g("commit", "-qm", "x")
                self.assertEqual(M.between("HEAD~2", "HEAD~1", [CRM + "store.tsx"]), [], "the money line did not change")
                self.assertEqual(M.between("HEAD~1", "HEAD", [CRM + "store.tsx"]), [CRM + "store.tsx"], "a removed money line")
            finally:
                os.chdir(here)


class TheRobot(unittest.TestCase):
    """land.phones_state with a pretend git and a pretend GitHub."""

    def state(self, tip, paths, branch="land/x", plan=None, runs=()):
        def fake_git(*a, **k):
            return "m" * 40 if "merge-base" in a else "\n".join(paths) if "--name-only" in a else tip if "--format=%B" in a else ""
        self.plan = mock.Mock(return_value=plan or {"parts": ["br"], "broad": [], "ios": [], "journeys": []})
        got = lambda b, wf, alone=False: list(runs) if wf == land.JOURNEYS_WF else []  # noqa: E731
        with mock.patch.object(land, "git", fake_git), mock.patch.object(land, "phone_plan", self.plan), \
                mock.patch.object(land, "change_key", lambda *a, **k: "k" * 12), mock.patch.object(land, "branch_runs", got), \
                mock.patch.object(land, "workflow_runs", lambda wf: []), \
                mock.patch.object(M, "changed_lines", lambda *a: ["let a = 1;"]):
            return land.phones_state(branch, "h" * 40, "m" * 40)

    def test_a_skip_line_does_not_skip_the_money_test(self):
        for tip in ("Phones-skip: only the gym panel changes", "Fixes red: 12"):
            st = self.state(tip, [SELL])
            self.assertEqual([i["id"] for i in st["items"]], ["journeys"], tip)
            self.assertEqual(st["verdict"], "wait", "it does not land before the test is green")
            self.plan.assert_not_called()
            self.assertIn("SellMembershipSheet.tsx", st["money"])
            self.assertIn("journeys", land.phone_line(st))

    def test_with_no_skip_line_the_money_test_comes_with_the_others_one_time(self):
        for journeys in ([], ["J8"]):
            st = self.state("R-1 x", [SELL], plan={"parts": ["br"], "broad": [], "ios": [], "journeys": journeys})
            self.assertEqual([i["id"] for i in st["items"]], ["android-default", "android-owner", "journeys"])

    def test_a_green_money_test_of_this_change_lets_it_land_and_a_red_one_stops_it(self):
        run = {"id": 5, "status": "completed", "head_branch": "land/x", "created_at": "2026-12-28T03:00:00Z",
               "head_sha": "h" * 40, "display_title": f"Cross-role journeys (owner phone, api 34) [land {'k' * 12}]"}
        for end, want in (("success", "pass"), ("failure", "fail")):
            st = self.state("Phones-skip: only the gym panel changes", [SELL], runs=[{**run, "conclusion": end}])
            self.assertEqual(st["verdict"], want)

    def test_still_works_other_code_with_a_skip_line_lands_with_no_phones(self):
        st = self.state("Phones-skip: only the gym panel changes", [CRM + "ui/Welcome.tsx"])
        self.assertEqual((st["verdict"], st["items"], st["skip"]), ("pass", [], "only the gym panel changes"))
        self.assertNotIn("money", st)

    def test_a_name_that_only_looks_like_a_release_does_not_skip_the_money_test(self):
        st = self.state("x", [SELL], branch="land/release-notes-fix")
        self.assertEqual([i["id"] for i in st["items"]], ["journeys"])

    def test_when_git_cannot_say_what_changed_the_branch_waits(self):
        def broken(*a, **k):
            if a[0] in ("merge-base", "diff"):
                raise land.LandError("git failed")
            return ""
        with mock.patch.object(land, "git", broken):
            st = land.phones_state("land/x", "h" * 40, "m" * 40)
        self.assertEqual((st["verdict"], st.get("later")), ("wait", True))

    def test_still_works_a_release_branch_starts_none(self):
        self.assertEqual(self.state("x", [SELL], branch="land/release-0.99.0")["items"], [])


if __name__ == "__main__":
    unittest.main()
