"""R-1293: after a repair of a phone test only the red parts run again (only_red.py, land.OldRuns)."""
import os
import subprocess
import sys
import tempfile
import unittest
import urllib.error
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import land  # noqa: E402
import only_red as o  # noqa: E402

OLD, KEY = "aaaaaaaaaaaa", "bbbbbbbbbbbb"
PARTS = ["u1", "u2", "u3"]
GREEN_END = "[qa] SCAN CLEAN\n[qa] status outside the u-parts: 0\n"
REACH = {"android": {"u1": ["u1.yaml", "sub-a.yaml"], "u2": ["u2.yaml", "sub-a.yaml"], "u3": ["u3.yaml"], "ua": []},
         "outside_android": ["seed.yaml"], "ios": {"ios-x": ["ios-x.yaml", "sub-a.yaml"], "ios-y": ["ios-y.yaml"]},
         "outside_ios": ["ios-start.yaml"], "journeys": ["xj-1.yaml"]}
QA = "apps/mobile/qa/"


def android(only=",".join(PARTS), key=KEY, prof="owner"):
    return {"id": f"android-{prof}", "workflow": land.QA_WF,
            "inputs": {"only": only, "api": "34", "profile": prof, "key": key},
            "title": f"Device QA (partial {only}, api 34, profile {prof}) [land {key}]"}


def ios(names, key=KEY):
    only = ",".join(names)
    return {"id": "ios", "workflow": land.IOS_WF, "inputs": {"only": only, "key": key},
            "title": f"iPhone trial only={only} [land {key}]"}


def run(rid, title, conclusion="failure", at="10", status="completed", sha="old"):
    return {"id": rid, "display_title": title, "status": status, "head_sha": sha,
            "conclusion": conclusion if status == "completed" else None,
            "created_at": f"2026-12-25T{at}:00:00Z", "updated_at": f"2026-12-25T{at}:30:00Z"}


def judge(item, runs, states=None, hit=(set(), ""), same=lambda r: True, whole=PARTS, read=None):
    return o.judge(item, runs, KEY, whole, same, lambda r: hit, read or (lambda r: (states or {})[r["id"]]),
                   lambda mine: land.runs_result(mine))


RED1 = {"u1": "red", "u2": "green", "u3": "flaky"}
FLOW1 = ({"u1"}, "")


class OnlyTheRedPartRunsAgain(unittest.TestCase):
    old = run(1, android(key=OLD)["title"])

    def test_a_repaired_test_keeps_the_greens(self):
        j = judge(android(), [self.old], {1: RED1}, FLOW1)
        self.assertEqual((j["result"], j["kept"], j["again"]),
                         ("missing", {"u2": 1, "u3": 1}, {"u1": "its flow changed"}))
        self.assertEqual(j["item"]["inputs"]["only"], "u1,noaffected")
        self.assertEqual(j["item"]["inputs"]["profile"], "owner")
        self.assertEqual(j["item"]["title"],
                         "Device QA (partial u1,noaffected, api 34, profile owner) [land bbbbbbbbbbbb]")

    def test_a_red_part_with_an_untouched_flow_runs_again_too(self):
        j = judge(android(), [self.old], {1: {"u1": "red", "u2": "red", "u3": "green"}}, FLOW1)
        self.assertEqual(sorted(j["again"]), ["u1", "u2"])
        self.assertIn("red in run 1", j["again"]["u2"])

    def test_red_then_green_passes_with_both_runs(self):
        new = run(2, judge(android(), [self.old], {1: RED1}, FLOW1)["item"]["title"], "success", "12", sha="new")
        j = judge(android(), [self.old, new], {1: RED1}, FLOW1)
        self.assertEqual((j["result"], j["again"], j["kept"]), ("pass", {}, {"u2": 1, "u3": 1}))

    def test_a_red_of_this_push_is_red_and_starts_nothing(self):
        new = run(2, android("u1,noaffected")["title"], "failure", "12", sha="new")
        j = judge(android(), [self.old, new], {1: RED1}, FLOW1)
        self.assertEqual((j["result"], j["run"]["id"]), ("fail", 2))

    def test_the_repair_run_that_still_goes_is_waited_for(self):
        new = run(2, android("u1,noaffected")["title"], at="12", status="in_progress")
        self.assertEqual(judge(android(), [self.old, new], {1: RED1}, FLOW1)["result"], "wait")

    def test_the_newest_result_of_a_part_wins(self):
        green, red = run(1, android(key=OLD)["title"], "success", "09"), run(2, android(key="c" * 12)["title"], at="11")
        states = {1: {p: "green" for p in PARTS}, 2: {"u1": "green", "u2": "red", "u3": "green"}}
        j = judge(android(), [green, red], states)
        self.assertEqual((set(j["again"]), set(j["kept"].values())), ({"u2"}, {2}))

    def test_an_app_change_keeps_nothing(self):
        j = judge(android(), [self.old], {1: RED1}, same=lambda r: False)
        self.assertEqual((j["kept"], sorted(j["again"]), j["item"]), ({}, PARTS, android()))

    def test_a_file_with_no_known_part_keeps_nothing(self):
        j = judge(android(), [self.old], {1: RED1}, (None, "no part is known for odd.yaml"))
        self.assertEqual((j["kept"], j["item"]), ({}, android()))

    def test_an_old_run_that_still_goes_counts_and_only_the_changed_part_starts(self):
        going = run(1, android(key=OLD)["title"], status="in_progress")
        j = judge(android(), [going], hit=FLOW1)
        self.assertEqual((j["result"], list(j["again"])), ("missing", ["u1"]))
        self.assertEqual(judge(android(), [going])["result"], "wait")
        # the shared stop rule: only a run with another app is cancelled
        self.assertEqual(land.stale_runs([going], KEY, lambda r: True), [])
        self.assertEqual(land.stale_runs([going], KEY), [going])

    def test_a_run_that_cannot_be_read_now_starts_nothing(self):
        j = judge(android(), [self.old], read=lambda r: None)
        self.assertEqual((j["result"], j["again"]), ("wait", {}))

    def test_the_other_phone_proves_nothing_here(self):
        j = judge(android(), [run(1, android(key=OLD, prof="default")["title"], "success")], {})
        self.assertEqual((j["kept"], sorted(j["again"])), ({}, PARTS))

    def test_a_whole_round_with_one_red_becomes_one_small_run(self):
        whole = land.phone_items({"broad": ["x"]}, KEY)[1]
        old = run(1, whole["title"].replace(KEY, OLD))
        j = judge(whole, [old], {1: RED1}, FLOW1)
        self.assertEqual(j["item"]["inputs"], {"api": "34", "profile": "owner", "key": KEY, "only": "u1,noaffected"})
        many = [f"u{n}" for n in range(100)]
        j = judge(whole, [old], {1: {}}, whole=many)
        self.assertEqual((j["item"], j["kept"]), (whole, {}))

    def test_the_iphone_group_with_one_red_of_twenty(self):
        names = [f"ios-n{n}" for n in range(20)]
        states = {n: "green" for n in names} | {"ios-n7": "red"}
        j = judge(ios(names), [run(1, ios(names, OLD)["title"])], {1: states}, ({"ios-n7"}, ""))
        self.assertEqual((j["item"]["inputs"]["only"], len(j["kept"])), ("ios-n7", 19))
        self.assertEqual(j["item"]["title"], f"iPhone trial only=ios-n7 [land {KEY}]")

    def test_an_iphone_name_brings_the_name_it_needs(self):
        names = ["ios-gate-qr", "ios-r783-cards"]
        j = judge(ios(names), [run(1, ios(names, OLD)["title"])], {1: {names[0]: "green", names[1]: "red"}})
        self.assertEqual((set(j["again"]), j["kept"]), (set(names), {}))

    def test_journeys_keep_a_green_run_only(self):
        it = land.phone_items({"journeys": ["J1"]}, KEY)[0]
        title = it["title"].replace(KEY, OLD)
        read = lambda r: o.states_of(r, "journeys", ["journeys"])  # noqa: E731
        self.assertEqual(judge(it, [run(1, title, "success")], read=read)["result"], "pass")
        self.assertEqual(judge(it, [run(1, title)], read=read)["result"], "missing")

    def test_the_summary_line_says_what_and_why(self):
        line = o.kept_line({"android-owner": judge(android(), [self.old], {1: RED1}, FLOW1)})
        self.assertEqual(line, "kept: android-owner 2 (u2, u3; run 1). Runs again: android-owner u1 (its flow changed)")
        self.assertEqual(o.kept_line({"x": judge(android(), [])}), "")


class WhichPartsAFlowTouches(unittest.TestCase):
    def hit(self, changed, own=None, alive=None, lane="owner", parts=("u1", "u2", "u3", "ua")):
        changed = [QA + c if "/" not in c else c for c in changed]
        return o.touched(changed, changed if own is None else own, set(changed) if alive is None else alive, REACH,
                         lane, parts)[0]

    def test_own_flow_shared_flow_and_another_lanes_flow(self):
        self.assertEqual(self.hit(["u3.yaml"]), {"u3", "ua"})  # ua: its flows are not known, so it runs again
        self.assertEqual(self.hit(["sub-a.yaml"]), {"u1", "u2", "ua"})
        self.assertEqual(self.hit(["ios-y.yaml"]), set())
        self.assertEqual(self.hit(["ios-y.yaml"], lane="ios", parts=("ios-x", "ios-y")), {"ios-y"})
        self.assertEqual(self.hit(["xj-1.yaml"], lane="journeys", parts=("journeys",)), {"journeys"})

    def test_unknown_or_common_flow_keeps_nothing(self):
        for name in ("new-one.yaml", "seed.yaml", ".maestro/ios/plus.yaml", QA + "fixtures/u1.yaml"):
            self.assertIsNone(self.hit([name]), name)
        self.assertIsNone(self.hit(["ios-start.yaml"], lane="ios"))

    def test_a_deleted_flow_touches_only_its_old_callers(self):
        self.assertEqual(self.hit(["gone.yaml", "u3.yaml"], alive={QA + "u3.yaml"}), {"u3", "ua"})

    def test_an_unknown_flow_that_only_main_changed_is_no_reason_to_start_all(self):
        self.assertEqual(self.hit(["new-one.yaml"], own=[], parts=("u1", "u2")), set())


class ReadingAnOldRun(unittest.TestCase):
    title = android(key=OLD)["title"]

    def read(self, log, conclusion="failure", parts=PARTS):
        o.pg._PARTIALS.clear()
        job = {"id": 9, "name": "device-qa (partial)", "conclusion": conclusion, "run_attempt": 1}
        with mock.patch.object(o.pg, "run_jobs", lambda rid: [job]), \
                mock.patch.object(o.pg, "job_log_or_none", lambda j: log):
            return o.states_of(run(1, self.title, conclusion), "owner", parts)

    LOG = "[qa] PART U1 FAILED TWICE\n[qa] PART U2 PASSED on its first try\n[qa] FLAKY U3: red, then green\n"

    def test_each_part_by_its_own_end_line(self):
        self.assertEqual(self.read(self.LOG + GREEN_END), {"u1": "red", "u2": "green", "u3": "flaky"})

    def test_a_cut_off_log_a_crash_or_a_cancel_proves_no_green(self):
        crash = self.LOG + "[qa] SCAN FOUND crash: boom\n[qa] status outside the u-parts: 0\n"
        for log in (self.LOG, None, crash):
            self.assertFalse(set(self.read(log).values()) & set(o.pg.GOOD), log)
        self.assertEqual(self.read(self.LOG + GREEN_END, "cancelled"), {})

    def test_a_log_that_is_gone_proves_nothing_and_a_limit_is_no_answer(self):
        def err(code):
            return mock.patch.object(o.pg, "partial_records", mock.Mock(
                side_effect=urllib.error.HTTPError("u", code, "x", None, None)))
        with err(410):
            self.assertEqual(o.states_of(run(1, self.title), "owner", PARTS), {})
        with err(429):
            self.assertRaises(urllib.error.HTTPError, o.states_of, run(1, self.title), "owner", PARTS)


class RealGit(unittest.TestCase):
    """The app key and the content compare on a real small repository, also after a rebase."""

    def setUp(self):
        d = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.addCleanup(d.cleanup)
        self.d, home = d.name, os.getcwd()
        self.addCleanup(os.chdir, home)
        os.chdir(self.d)
        self.g("init", "-q", "-b", "main")
        for k, v in (("user.email", "t@example.com"), ("user.name", "t"), ("core.autocrlf", "false")):
            self.g("config", k, v)
        self.base = self.save({"apps/mobile/src/a.ts": "1\n", QA + "u1.yaml": "x\n", QA + "u2.yaml": "x\n",
                               QA + "run-device-qa.sh": "x\n"})
        self.old = self.save({"apps/mobile/src/a.ts": "2\n", QA + "u1.yaml": "wrong\n"})

    def g(self, *a):
        return subprocess.run(["git", *a], capture_output=True, text=True, check=True).stdout.strip()

    def save(self, files):
        for p, t in files.items():
            os.makedirs(os.path.dirname(p), exist_ok=True)
            with open(p, "w", encoding="utf-8", newline="\n") as f:
                f.write(t)
        self.g("add", "-A")
        self.g("commit", "-q", "-m", "c")
        return self.g("rev-parse", "HEAD")

    def runs(self, main, head):
        return land.OldRuns(self.g("merge-base", main, head), head, main, KEY, {})

    def test_a_test_repair_is_the_same_app_and_app_or_tool_edits_are_not(self):
        r = run(1, "t", sha=self.old)
        new = self.save({QA + "u1.yaml": "right\n"})
        self.assertNotEqual(land.change_key(self.base, self.old), land.change_key(self.base, new))
        x = self.runs(self.base, new)
        self.assertTrue(x.same(r))
        self.assertEqual(x.names(self.old, new), [QA + "u1.yaml"])
        for p in ("apps/mobile/src/a.ts", QA + "run-device-qa.sh", QA + "fixtures/f.csv"):
            self.g("checkout", "-q", "--detach", new)
            self.assertFalse(self.runs(self.base, self.save({p: "9\n"})).same(r), p)
        self.assertFalse(x.same(run(1, "t", sha="f" * 40)))

    def test_a_rebase_in_between_keeps_the_app_and_sees_mains_flow_edit(self):
        self.g("checkout", "-q", "-b", "work", self.old)
        self.save({QA + "u1.yaml": "right\n"})
        self.g("checkout", "-q", "main")
        self.g("reset", "-q", "--hard", self.base)
        main = self.save({QA + "u2.yaml": "newer\n", "docs/x.md": "n\n"})
        self.g("checkout", "-q", "work")
        self.g("rebase", "-q", "main")
        x = self.runs(main, self.g("rev-parse", "HEAD"))
        r = run(1, "t", sha=self.old)
        self.assertTrue(x.same(r))
        with mock.patch.object(land, "ask_flows", lambda *a: REACH):
            self.assertEqual(x.changed(r, "owner", PARTS), ({"u1", "u2"}, ""))

    def test_a_red_run_is_not_read_again_while_its_repair_run_goes(self):
        x = self.runs(self.base, self.old)
        old = run(1, android(key=OLD)["title"])
        for new, asked in ((run(2, android()["title"], at="12", status="in_progress"), False),
                           (run(2, android()["title"], "success", "12"), True),
                           (run(2, android()["title"], at="09", status="in_progress"), True)):
            x.runs = {"w": [old, new]}
            with mock.patch.object(o, "states_of", return_value=RED1) as reader:
                x.read(old, "owner", PARTS)
            self.assertEqual(reader.called, asked)


class TheRealFlowMap(unittest.TestCase):
    def test_every_whole_round_part_and_trial_is_in_the_map(self):
        import flows_to_check as ftc
        import qa_shards
        got = ftc.part_flows()
        self.assertEqual(set(qa_shards.whole_round_parts()) - set(got["android"]), set())
        self.assertEqual(set(got["ios"]), set(ftc.IOS_TRIAL))
        self.assertIn("ios-r917-join.yaml", got["ios"]["ios-r917"])
        self.assertTrue(got["journeys"])


if __name__ == "__main__":
    unittest.main()
