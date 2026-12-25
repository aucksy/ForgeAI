#!/usr/bin/env python3
"""Self-tests for test_faults.py (R-928, owner 6 Dec 2026: "I want these wrong test cases issues tracked and analysed
if we see these again so we can keep tightning the framework"). Seconds; no network.

Run: python3 -m unittest discover -s scripts/ci -p 'test_test_faults.py'
"""
import json
import os
import shutil
import stat
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import test_faults as tf  # noqa: E402

LOG = os.path.join(HERE, "..", "..", "docs", "qa", "test-faults.jsonl")


def run(rid, wf="ci.yml", concl="failure", sig=("check: unit tests",), at="2026-12-06T06:00:00Z", branch="main",
        title="x"):
    return {"id": rid, "path": f".github/workflows/{wf}", "conclusion": concl, "sig": list(sig), "created_at": at,
            "head_branch": branch, "display_title": title, "head_sha": f"s{rid}"}


def row(i, cause="new-test-not-run-alone", verdict="WRONG_TEST", runs=(1,), date="2026-12-06", lock="owed:R-928",
        fix="abc1234"):
    return {"id": f"TF-{i:03d}", "date": date, "workflow": "ci.yml", "signature": "check: unit tests",
            "runs": list(runs), "verdict": verdict, "cause": cause, "what": "w", "fix": fix, "lock": lock}


class Guarding(unittest.TestCase):
    def test_only_runs_that_guard_main_count(self):
        self.assertTrue(tf.guards(run(1)))
        self.assertTrue(tf.guards(run(2, wf="qa-device.yml", title="Device QA (Android emulator, + uat)")))
        self.assertFalse(tf.guards(run(3, wf="qa-device.yml", title="Device QA (partial u705, api 34, profile default)")))
        self.assertFalse(tf.guards(run(4, wf="ios.yml", title="iPhone trial only=ios-r899-plus")))
        self.assertTrue(tf.guards(run(5, wf="ios-release.yml", branch="v0.82.0")))
        self.assertTrue(tf.guards(run(10, wf="ios.yml", title="iPhone build (simulator)")))  # a whole iPhone run on main
        self.assertFalse(tf.guards(run(6, branch="feature-x")))

    def test_a_try_out_round_is_never_a_guard(self):
        # R-1099 12a A1.9 (task 1.14 a): a try-out round is counted apart, even on main; a shared run still counts.
        self.assertFalse(tf.guards(run(7, wf="qa-device.yml", title="Try-out (lab/x)")))
        self.assertFalse(tf.guards(run(8, wf="ios.yml", title="Try-out (lab/x)")))
        self.assertTrue(tf.guards(run(9, wf="qa-device.yml", title="Device QA (owner phone, api 34)")))


class Grouping(unittest.TestCase):
    def test_same_signature_in_a_row_is_one_incident(self):
        runs = [run(1, at="2026-12-06T01:00:00Z"), run(2, at="2026-12-06T02:00:00Z")]
        inc = tf.incidents(runs)
        self.assertEqual([i["runs"] for i in inc], [[1, 2]])

    def test_a_cancelled_run_between_does_not_split_but_a_green_one_does(self):
        runs = [run(1, at="2026-12-06T01:00:00Z"), run(2, concl="cancelled", at="2026-12-06T02:00:00Z"),
                run(3, at="2026-12-06T03:00:00Z"), run(4, concl="success", at="2026-12-06T04:00:00Z"),
                run(5, at="2026-12-06T05:00:00Z")]
        self.assertEqual([i["runs"] for i in tf.incidents(runs)], [[1, 3], [5]])

    def test_a_different_signature_is_a_new_incident(self):
        runs = [run(1, at="2026-12-06T01:00:00Z"), run(2, sig=("check: typecheck",), at="2026-12-06T02:00:00Z")]
        self.assertEqual(len(tf.incidents(runs)), 2)

    def test_timed_out_and_startup_failure_count_as_red(self):
        runs = [run(1, concl="timed_out"), run(2, wf="qa-journeys.yml", concl="startup_failure")]
        self.assertEqual(len(tf.incidents(runs)), 2)

    def test_unsorted_are_incidents_with_a_run_not_in_the_log(self):
        inc = tf.incidents([run(1, at="2026-12-06T01:00:00Z"), run(7, wf="qa-journeys.yml")])
        self.assertEqual([i["runs"] for i in tf.unsorted(inc, [row(1, runs=[1])])], [[7]])


class Rows(unittest.TestCase):
    def test_a_good_row_passes(self):
        self.assertEqual(tf.row_problems(row(1)), [])

    def test_lazy_rows_are_refused(self):
        self.assertTrue(tf.row_problems(row(1, cause="flaky")))            # not in the fixed cause list
        self.assertTrue(tf.row_problems(row(1, verdict="MAYBE")))           # not a verdict
        self.assertTrue(tf.row_problems(row(1, fix="")))                    # no fix commit
        self.assertTrue(tf.row_problems(row(1, lock="none")))               # no lock and no owed card
        self.assertTrue(tf.row_problems(row(1, runs=[])))                   # no runs

    def test_a_cloud_row_needs_no_fix_commit(self):
        self.assertEqual(tf.row_problems(row(1, verdict="CLOUD", cause="cloud-machine", fix="", lock="none")), [])


class Report(unittest.TestCase):
    def test_a_cause_seen_twice_is_tighten(self):
        lines = tf.report([row(1), row(2, runs=[2])], today="2026-12-06")
        self.assertTrue(any("TIGHTEN" in l and "new-test-not-run-alone" in l for l in lines))

    def test_a_cause_seen_again_after_its_lock_is_lock_leaked(self):
        rows = [row(1, date="2026-12-01", lock="deadbee"), row(2, runs=[2], date="2026-12-06")]
        lines = tf.report(rows, today="2026-12-06", lock_dates={"deadbee": "2026-12-02"})
        self.assertTrue(any("LOCK LEAKED" in l for l in lines))

    def test_owed_locks_are_listed(self):
        lines = tf.report([row(1, lock="owed:R-999")], today="2026-12-06")
        self.assertTrue(any("OWED" in l and "R-999" in l for l in lines))

    def test_counts_by_verdict(self):
        lines = tf.report([row(1), row(2, runs=[2], verdict="APP_BUG", cause="app-bug")], today="2026-12-06")
        self.assertTrue(any("WRONG_TEST 1" in l for l in lines))
        self.assertTrue(any("APP_BUG 1" in l for l in lines))


class OwedLocksExpire(unittest.TestCase):
    """R-993 (owner, 11 Dec 2026): a lock may stay owed 7 days at most; rows from before 11 Dec start on 11 Dec."""

    def test_due_is_seven_days_from_the_row_or_the_fair_start(self):
        self.assertEqual(tf.owed_due(row(1, date="2026-12-05")), "2026-12-18")
        self.assertEqual(tf.owed_due(row(1, date="2026-12-14")), "2026-12-21")

    def test_overdue_only_after_the_due_day(self):
        rows = [row(1, date="2026-12-05", lock="owed:R-928"), row(2, runs=[2], date="2026-12-05", lock="abc1234")]
        self.assertEqual(tf.overdue(rows, "2026-12-18"), [])
        self.assertEqual([r["id"] for r in tf.overdue(rows, "2026-12-19")], ["TF-001"])

    def test_app_bug_lock_only_on_an_app_bug_row(self):
        self.assertTrue(tf.row_problems(row(1, lock="n/a: app bug")))
        self.assertEqual(tf.row_problems(row(1, verdict="APP_BUG", cause="app-bug", lock="n/a: app bug")), [])

    def bug(self, **kw):
        r = dict(row(1, verdict="APP_BUG", cause="app-bug", lock="n/a: app bug", date="2026-12-24"), serious=False,
                 member_sees="The number sits at the top of its box.", phone="iPhone", reach="every iPhone member")
        r.update(kw)
        return {k: v for k, v in r.items() if v is not None}

    def test_an_app_bug_from_24_december_says_serious_and_what_a_member_sees(self):
        # R-1099 D3, D4, D13: a serious bug blocks the release; every other one goes on his list in plain words.
        self.assertEqual(tf.row_problems(self.bug()), [])
        self.assertEqual(tf.row_problems(self.bug(serious=True)), [])
        self.assertTrue(tf.row_problems(self.bug(serious=None)))
        self.assertTrue(tf.row_problems(self.bug(serious="no")))
        for field in ("member_sees", "phone", "reach"):
            self.assertIn(field, " ".join(tf.row_problems(self.bug(**{field: None}))))
            self.assertIn(field, " ".join(tf.row_problems(self.bug(**{field: "  "}))))
        # Negative: a row from before the rule, and a row that is no app bug, owe none of these fields.
        self.assertEqual(tf.row_problems(row(1, verdict="APP_BUG", cause="app-bug", lock="n/a: app bug")), [])
        self.assertEqual(tf.row_problems(row(1, date="2026-12-24")), [])

    def test_an_open_bug_names_its_card_or_tracker_row(self):
        for fix in ("open:R-1099", "open:F472"):
            self.assertEqual(tf.row_problems(self.bug(fix=fix)), [])
            self.assertTrue(tf.is_open(self.bug(fix=fix)))
        self.assertFalse(tf.is_open(self.bug()))
        self.assertTrue(tf.row_problems(self.bug(fix="open:")))
        self.assertTrue(tf.row_problems(self.bug(fix="open:later")))
        self.assertTrue(tf.row_problems(row(1, fix="open:R-1")), "only an app bug may stay open")
        # An open bug is on his list whatever its date, so it owes the words also when it is old.
        self.assertIn("member_sees", " ".join(tf.row_problems(self.bug(fix="open:R-1", date="2026-12-01",
                                                                       member_sees=None))))

    def test_a_known_bug_no_test_shows_needs_no_run(self):
        self.assertEqual(tf.row_problems(self.bug(fix="open:F472", workflow="none", runs=[])), [])
        self.assertTrue(tf.row_problems(self.bug(fix="open:F472", runs=[])), "a test's own row names its run")
        self.assertEqual(tf.row_problems(self.bug(workflow="none", runs=[])), [], "TF-246: also once its fix landed")
        self.assertTrue(tf.row_problems(self.bug(fix=None, workflow="none", runs=[])), "it still needs its fix")
        self.assertTrue(tf.row_problems(dict(row(1), workflow="none", runs=[])), "only an app bug")

    def test_run_minutes_must_be_a_number(self):
        r = row(1)
        r["run_minutes"] = "lots"
        self.assertTrue(tf.row_problems(r))
        r["run_minutes"] = 42.5
        self.assertEqual(tf.row_problems(r), [])

    def test_a_lock_commit_must_touch_a_check(self):
        self.assertTrue(tf.is_check_path("scripts/ci/tap_lint.py"))
        self.assertTrue(tf.is_check_path("apps/mobile/test/x.test.ts"))
        self.assertTrue(tf.is_check_path(".github/workflows/ci.yml"))
        self.assertTrue(tf.is_check_path("scripts/githooks/pre-push"))
        self.assertFalse(tf.is_check_path("docs/qa/test-faults.jsonl"))
        self.assertFalse(tf.is_check_path("apps/mobile/src/app/index.tsx"))


class LockAreas(unittest.TestCase):
    """wait-guard (R-1073, F406, 17 Dec 2026): an overdue lock holds only land branches that touch its area."""

    def r(self, cause, workflow):
        return dict(row(1, cause=cause), workflow=workflow)

    def test_phone_workflows_give_the_phone_area(self):
        for wf in ("qa-device.yml", "qa-journeys.yml", "ios.yml", "ios-release.yml"):
            self.assertEqual(tf.lock_area(self.r("flow-scroll", wf)), "phone", wf)

    def test_other_test_faults_give_the_tests_area(self):
        for c in ("fixture-fixed-date", "test-typecheck", "test-missing-native-stub", "outside-service-blip"):
            self.assertEqual(tf.lock_area(self.r(c, "ci.yml")), "tests", c)

    def test_cards_checks_and_causes_with_no_area(self):
        self.assertEqual(tf.lock_area(self.r("card-paperwork", "release-apk.yml")), "cards")
        for c in ("checker-reads-system-ui", "checker-wrong-rule", "whole-run-cancelled"):
            self.assertEqual(tf.lock_area(self.r(c, "ci.yml")), "checks", c)
        for c in ("lint-not-run-before-push", "doc-list-missing-row", "app-bug", "inherited-red", "cloud-machine",
                  "unknown"):
            self.assertEqual(tf.lock_area(self.r(c, "ci.yml")), "all", c)

    def test_every_scoped_cause_is_a_known_cause_and_every_area_has_a_name(self):
        self.assertEqual(set(tf.TEST_CAUSES) - set(tf.CAUSES), set())
        self.assertEqual(set(tf.CHECK_CAUSES) - set(tf.CAUSES), set())
        self.assertEqual(set(tf.AREA_NAMES), {"phone", "tests", "cards", "checks", "all"})

    def test_in_area_reads_one_file(self):
        yes = {"phone": ("apps/mobile/src/a.ts", "apps/dashboard/src/x.tsx", "apps/dashboard/e2e-live/s.mjs",
                         "apps/mobile/qa/a.yaml", ".maestro/ios/a.yaml"),
               "tests": ("apps/mobile/src/a.ts", "apps/hq/public/app.js", "deploy/panel/pay.js",
                         "supabase/migrations/1.sql", "packages/x/a.ts", "tools/x.test.mjs"),
               "cards": ("docs/changes/R-1.json",),
               "checks": ("scripts/ci/x.py", ".github/workflows/ci.yml", "apps/mobile/qa/r705_narrow.py"),
               "all": ("docs/x.md", "anything")}
        no = {"phone": ("deploy/panel/worker.js", "scripts/ci/land.py", "apps/hq/public/app.js", "docs/x.md"),
              "tests": ("scripts/ci/land.py", "scripts/ci/test_land.py", ".github/workflows/ci.yml", "docs/x.md",
                        "openspec/changes/x/tasks.md"),
              "cards": ("docs/x.md", "scripts/ci/x.py"),
              "checks": ("docs/qa/test-faults.jsonl", "apps/mobile/src/a.ts", "docs/x.md")}
        for area, paths in yes.items():
            for p in paths:
                self.assertTrue(tf.in_area(area, p), (area, p))
        for area, paths in no.items():
            for p in paths:
                self.assertFalse(tf.in_area(area, p), (area, p))

    def test_holds_reads_the_branch_files(self):
        ph = self.r("flow-timing", "ios.yml")
        self.assertTrue(tf.holds(ph, [".maestro/ios/a.yaml"]))
        self.assertTrue(tf.holds(ph, ["apps/mobile/src/a.ts"]))
        self.assertFalse(tf.holds(ph, ["scripts/ci/land.py", "docs/x.md"]))
        self.assertFalse(tf.holds(ph, []))
        self.assertTrue(tf.holds(self.r("app-bug", "ci.yml"), []))

    def test_report_says_which_branches_an_overdue_lock_holds(self):
        r = dict(row(1, date="2026-12-05", cause="flow-scroll"), workflow="qa-device.yml")
        lines = tf.report([r], today="2026-12-19")
        self.assertTrue(any("OVERDUE" in ln and "app code or phone tests" in ln for ln in lines), lines)


class UnexplainedRedsExpire(unittest.TestCase):
    """F406 part 1: an UNKNOWN row is overdue 2 days after its date; rows from before 17 Dec 2026 never are."""

    def rows(self):
        return [{"id": "TF-101", "date": "2026-12-17", "verdict": "UNKNOWN"},
                {"id": "TF-102", "date": "2026-12-18", "verdict": "UNKNOWN"},
                {"id": "TF-103", "date": "2026-12-16", "verdict": "UNKNOWN"},
                {"id": "TF-104", "date": "2026-12-17", "verdict": "WRONG_TEST"}]

    def test_two_days_ago_is_overdue_yesterday_is_not(self):
        self.assertEqual(tf.overdue_unknowns(self.rows(), "2026-12-19"), ["TF-101"])

    def test_before_the_rule_never_overdue(self):
        self.assertNotIn("TF-103", tf.overdue_unknowns(self.rows(), "2027-01-30"))

    def test_other_verdicts_never_overdue(self):
        self.assertNotIn("TF-104", tf.overdue_unknowns(self.rows(), "2027-01-30"))

    def test_takes_a_date_too(self):
        import datetime as dt
        self.assertEqual(tf.overdue_unknowns(self.rows(), dt.date(2026, 12, 20)), ["TF-101", "TF-102"])


class Repeats(unittest.TestCase):
    """R-993: the tracker's weekly line, "Repeats this week: N", and what each cost in run hours."""

    def test_a_cause_back_after_its_built_lock_is_a_repeat(self):
        rows = [row(1, date="2026-12-01", lock="deadbee"), row(2, runs=[2, 3], date="2026-12-09")]
        rows[1]["run_minutes"] = 90
        w = tf.weekly(rows, today="2026-12-11", lock_dates={"deadbee": "2026-12-02"})
        self.assertEqual(w["repeats"], 1)
        self.assertEqual(w["items"][0]["id"], "TF-002")
        self.assertEqual(w["items"][0]["hours"], 1.5)

    def test_older_than_a_week_or_no_built_lock_is_not_a_repeat(self):
        rows = [row(1, date="2026-12-01", lock="owed:R-1"), row(2, runs=[2], date="2026-12-09"),
                row(3, runs=[3], date="2026-12-01", cause="flow-scroll", lock="beef123"),
                row(4, runs=[4], date="2026-12-03", cause="flow-scroll")]
        w = tf.weekly(rows, today="2026-12-11", lock_dates={"beef123": "2026-12-02"})
        self.assertEqual(w["repeats"], 0)

    def test_unknown_run_time_is_not_zero(self):
        rows = [row(1, date="2026-12-01", lock="deadbee"), row(2, runs=[2], date="2026-12-09")]
        w = tf.weekly(rows, today="2026-12-11", lock_dates={"deadbee": "2026-12-02"})
        self.assertIsNone(w["items"][0]["hours"])
        self.assertIsNone(w["hours"])


class CommittedLog(unittest.TestCase):
    """The log in the repo itself is valid: every row passes row_problems, ids are unique, no run twice."""

    def test_the_committed_log_is_valid(self):
        with open(LOG, encoding="utf-8") as f:
            rows = tf.load(f.read())
        self.assertTrue(rows)
        for r in rows:
            self.assertEqual(tf.row_problems(r), [], r.get("id"))
        self.assertEqual(len({r["id"] for r in rows}), len(rows))
        all_runs = [x for r in rows for x in r["runs"]]
        self.assertEqual(len(set(all_runs)), len(all_runs))

    def test_every_lock_commit_is_a_real_check(self):
        """R-993: a lock commit exists and changes a check. Needs history: runs before push (prepush_fast), and is
        skipped in CI's one-commit checkout."""
        import subprocess
        have = subprocess.run(["git", "cat-file", "-e", "8f09c011d^{commit}"], cwd=os.path.dirname(LOG),
                              capture_output=True).returncode == 0
        if not have:
            self.skipTest("no git history here (CI's shallow checkout)")
        with open(LOG, encoding="utf-8") as f:
            rows = tf.load(f.read())
        # F614: the landing robot can give a commit a new number (a rebase). The old number is then only on the
        # laptop that made it, so a row that is on main already is judged by its commit only where that commit exists.
        self.assertEqual(tf.lock_commit_problems(tf.unless_lost(rows, tf.rows_on_main())), [])

    def test_a_lost_lock_commit_counts_only_in_a_new_row(self):
        a = dict(A, id="TF-900", lock="deadbeef0")
        self.assertEqual(tf.unless_lost([a], [a]), [])
        self.assertEqual(tf.unless_lost([a], []), [a])
        self.assertEqual(tf.unless_lost([dict(a, lock="deadbeef1")], [a]), [dict(a, lock="deadbeef1")])
        real = dict(a, lock="8f09c011d")
        import subprocess
        if subprocess.run(["git", "cat-file", "-e", "8f09c011d^{commit}"], cwd=os.path.dirname(LOG), capture_output=True).returncode == 0:
            self.assertEqual(tf.unless_lost([real], [real]), [real])


# machine-wait (F406 change 10): rows for class FaultIds
A = {"id": "TF-123", "date": "2026-12-15", "workflow": "ci.yml", "signature": "main fault A", "runs": [1],
     "verdict": "WRONG_TEST", "what": "a", "lock": "owed:R-1"}
B = dict(A, date="2026-12-17", signature="branch fault B", runs=[2], what="b", lock="owed:R-2")
C = dict(A, id="TF-124", date="2026-12-16", signature="land fault C", runs=[3])


def rmtree(path):
    """Remove a temp git repo (git's object files are read-only on Windows)."""
    for d, _, names in os.walk(path):
        for n in names:
            os.chmod(os.path.join(d, n), stat.S_IREAD | stat.S_IWRITE)
    shutil.rmtree(path, True)


class FaultIds(unittest.TestCase):
    """machine-wait (F406 change 10, design D3): fault numbers never clash across branches. The next number reads main
    and every land/ branch, check names a clash, renumber gives a clashing row a free number. Each repo test makes a
    temp git repo: "main" (log [A]), "land" (land/other: log [A, C]) and the branch "mine" from main's commit."""

    def git(self, *args):
        return subprocess.run(["git", *args], cwd=self.root, capture_output=True, text=True, encoding="utf-8",
                              check=True).stdout.strip()

    def write(self, name, text):
        path = os.path.join(self.root, name)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8", newline="") as f:
            f.write(text)

    def read(self, name):
        with open(os.path.join(self.root, name), encoding="utf-8", newline="") as f:
            return f.read()

    def log(self, rows):
        self.write(tf.LOG_PATH, "".join(json.dumps(r) + "\n" for r in rows))

    def commit(self, msg):
        self.git("add", "-A")
        self.git("commit", "-q", "-m", msg)

    def repo(self, land=False):
        self.root = tempfile.mkdtemp()
        self.addCleanup(rmtree, self.root)
        self.git("init", "-q")
        self.git("config", "user.email", "t@example.com")
        self.git("config", "user.name", "t")
        self.git("config", "core.autocrlf", "false")
        self.log([A])
        self.write("docs/main.md", "main: TF-123 is fault A\n")
        self.commit("main")
        main = self.git("rev-parse", "HEAD")
        self.git("update-ref", "refs/remotes/origin/main", "HEAD")
        if land:
            self.git("checkout", "-q", "-b", "other")
            self.log([A, C])
            self.commit("land")
            self.git("update-ref", "refs/remotes/origin/land/other", "HEAD")
        self.git("checkout", "-q", "-b", "mine", main)

    def renumber(self):
        said = []
        n = tf.renumber(root=self.root, out=said.append)
        return n, said

    def test_id_problems_names_each_clash(self):
        both = tf.id_problems([A, B], [A])
        self.assertEqual(len(both), 2, both)
        self.assertIn("TF-123 is used by 2 rows in the fault log: run python3 scripts/ci/test_faults.py renumber", both)
        self.assertTrue(any(p.startswith("TF-123 on this branch is another fault than TF-123 on main (main fault A)")
                            for p in both), both)
        one = tf.id_problems([B], [A])
        self.assertEqual(len(one), 1, one)
        self.assertTrue(one[0].startswith("TF-123 on this branch is another fault than TF-123 on main (main fault A)"),
                        one)
        self.assertEqual(tf.id_problems([dict(A, lock="abc1234")], [A]), [])
        self.assertEqual(tf.id_problems([dict(B, runs=[9], date=A["date"], signature=A["signature"])], [A]), [])

    def test_a_run_in_two_rows_is_named(self):
        """R-1294: what CommittedLog refuses in CI, the push check says before the push."""
        rows = [{"id": "TF-1", "runs": [51, 52]}, {"id": "TF-2", "runs": [53]}, {"id": "TF-3", "runs": [52]}]
        out = tf.id_problems(rows, [])
        self.assertEqual(len(out), 1, out)
        self.assertIn("run 52 stands in 2 rows (TF-1, TF-3)", out[0])
        self.assertEqual(tf.id_problems(rows[:2], []), [])

    def test_next_number_reads_every_list(self):
        self.assertEqual(tf.next_number([{"id": "TF-009"}], [A], [C, {"id": "x"}]), 125)
        self.assertEqual(tf.next_number(), 1)

    def test_taken_rows_reads_main_and_land_branches(self):
        self.repo(land=True)
        self.assertEqual({r["id"] for r in tf.taken_rows(root=self.root)}, {"TF-123", "TF-124"})

    def test_renumber_after_a_rebase(self):
        self.repo(land=True)
        self.log([A, B])
        self.write("docs/mine.md", "B is TF-123\n")
        self.commit("mine")
        n, said = self.renumber()
        self.assertEqual(n, 1, said)
        rows = tf.load(self.read(tf.LOG_PATH))
        self.assertEqual([r["id"] for r in rows], ["TF-123", "TF-125"])
        self.assertEqual(rows[1]["signature"], "branch fault B")
        self.assertEqual(self.read("docs/mine.md"), "B is TF-125\n")
        self.assertEqual(self.read("docs/main.md"), "main: TF-123 is fault A\n")
        self.assertTrue(any("renumbered TF-123 -> TF-125" in s for s in said), said)
        self.assertEqual(self.renumber(), (0, ["nothing to renumber"]))

    def test_an_edited_main_row_is_not_renumbered(self):
        self.repo()
        self.log([dict(A, lock="abc1234")])
        self.commit("mine")
        before = self.read(tf.LOG_PATH)
        self.assertEqual(self.renumber(), (0, ["nothing to renumber"]))
        self.assertEqual(self.read(tf.LOG_PATH), before)

    def test_two_branch_rows_with_one_number(self):
        self.repo()
        self.log([A, dict(B, id="TF-130"), dict(C, id="TF-130")])
        self.write("docs/mine.md", "see TF-130\n")
        self.commit("mine")
        n, said = self.renumber()
        self.assertEqual(n, 1, said)
        self.assertEqual([r["id"] for r in tf.load(self.read(tf.LOG_PATH))], ["TF-123", "TF-130", "TF-131"])
        self.assertEqual(self.read("docs/mine.md"), "see TF-130\n")
        self.assertTrue(any("were not changed" in s for s in said), said)

    def test_renumber_stops_on_a_merge_marker(self):
        self.repo()
        text = "<<<<<<< HEAD\n" + self.read(tf.LOG_PATH)
        self.write(tf.LOG_PATH, text)
        n, said = self.renumber()
        self.assertEqual(n, -1, said)
        self.assertTrue(any("is not a fault row" in s for s in said), said)
        self.assertEqual(self.read(tf.LOG_PATH), text)


# landing-train F: the TF row's line (design.md F), a regex as the file holds it.
TF_LINE = (r"CAUGHT ERROR \([^)]*\): .*'\[ForgeErr\] our server address "
           r"https://(app\.mettleup\.fit|forgeai\.aakashpahuja\.in)/sb failed \(no answer")
F408_LINE = r"CAUGHT ERROR \([^)]*\): .*'\[ForgeErr\] start/account'"


class LineProblems(unittest.TestCase):
    """landing-train C.6: a fault row's line must compile, start with CAUGHT ERROR, be narrow, and match no real error."""

    def real(self):
        with open(tf.REAL_APP_ERRORS, encoding="utf-8") as f:
            return [l for l in f.read().splitlines() if l.strip()]

    def test_the_fixture_file_has_six_real_lines(self):
        real = self.real()
        self.assertEqual(len(real), 6)
        self.assertIn("example.invalid", real[5])
        with open(tf.REAL_APP_ERRORS, "rb") as f:
            self.assertFalse(f.read().startswith(b"\xef\xbb\xbf"))

    def test_the_tf_line_passes(self):
        self.assertEqual(tf.line_problems(TF_LINE, real=self.real()), [])
        self.assertEqual(tf.line_problems(TF_LINE), [])

    def test_match_all_is_refused_three_times(self):
        p = tf.line_problems(".*")
        self.assertEqual(len(p), 3, p)
        self.assertEqual(p[0], "line must start with CAUGHT ERROR: only caught-error rows can be relabelled")
        self.assertEqual(p[1], "line is too broad: at least 20 plain characters")
        self.assertEqual(p[2], "line also matches a real app error: " + self.real()[0])
        self.assertTrue(p[2].startswith("line also matches a real app error: APP CRASH (UATA1): "))

    def test_any_caught_error_is_too_broad(self):
        p = tf.line_problems("CAUGHT ERROR .*")
        self.assertEqual(p, ["line is too broad: at least 20 plain characters",
                             "line also matches a real app error: " + self.real()[3]])
        self.assertTrue(p[1].startswith("line also matches a real app error: CAUGHT ERROR (UATA1): "))

    def test_a_line_matching_the_f408_error_is_refused(self):
        p = tf.line_problems(F408_LINE)
        self.assertEqual(p, ["line also matches a real app error: " + self.real()[4]])
        self.assertTrue(p[0].startswith("line also matches a real app error: CAUGHT ERROR (UATPICS): "))

    def test_a_broken_pattern_is_one_message(self):
        self.assertEqual(tf.line_problems("("), ["line must be a valid Python pattern"])

    def test_a_row_with_the_designed_line_cause_and_the_tf_line_passes(self):
        r = dict(row(138, cause="test-flags-designed-app-line", fix="abc1234", lock="def5678"), line=TF_LINE)
        self.assertEqual(tf.row_problems(r), [])
        self.assertIn("test-flags-designed-app-line", tf.TEST_CAUSES)

    def test_a_rows_bad_line_is_reported(self):
        r = row(138, cause="test-flags-designed-app-line", fix="abc1234", lock="def5678")
        self.assertEqual(tf.row_problems(dict(r, line="(")), ["line must be a valid Python pattern"])
        self.assertIn("line must start with CAUGHT ERROR: only caught-error rows can be relabelled",
                      tf.row_problems(dict(r, line=".*")))
        self.assertIn("line is too broad: at least 20 plain characters", tf.row_problems(dict(r, line="CAUGHT ERROR .*")))
        p = tf.row_problems(dict(r, line=F408_LINE))
        self.assertTrue(any(x.startswith("line also matches a real app error: CAUGHT ERROR (UATPICS): ") for x in p), p)

    def test_an_unknown_cause_is_still_reported(self):
        p = tf.row_problems(dict(row(138, cause="no-such-cause"), line=TF_LINE))
        self.assertIn("cause must be a key of CAUSES in scripts/ci/test_faults.py (add a new kind there, with its lock)", p)

    def test_a_missing_fixture_file_never_lets_a_pattern_through(self):
        old_path, old_cache = tf.REAL_APP_ERRORS, tf._REAL_LINES
        try:
            tf.REAL_APP_ERRORS, tf._REAL_LINES = os.path.join(HERE, "no-such-file.txt"), None
            self.assertEqual(tf.line_problems(TF_LINE), ["fixtures/real_app_errors.txt is missing"])
        finally:
            tf.REAL_APP_ERRORS, tf._REAL_LINES = old_path, old_cache


if __name__ == "__main__":
    unittest.main()
