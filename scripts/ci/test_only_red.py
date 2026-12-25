"""R-1293: after a repair of a phone test only the red parts run again (only_red.py, land.OldRuns)."""
import os
import re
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

    def test_a_second_try_of_the_red_parts_keeps_the_greens_of_the_same_push(self):
        # 26 Dec 2026, run 51804350916: one red part of 125, and its whole group of 2 hours 34 minutes ran again
        whole = land.phone_items({"broad": ["x"]}, KEY)[1]
        first, states = run(1, whole["title"], sha="new"), {1: RED1 | {"u9": "red"}}
        self.assertEqual(judge(whole, [first], states)["result"], "fail")  # nobody started a second try yet
        only, _ = o.small_try(first, [first], PARTS, lambda r, lane, parts: states[1])
        self.assertEqual(only, {"only": "u1,u9,noaffected", "api": "34", "profile": "owner", "key": KEY})
        title = android(only["only"])["title"]
        going = run(2, title, at="12", status="in_progress", sha="new")
        self.assertEqual(judge(whole, [first, going], states)["result"], "wait")
        self.assertEqual(judge(whole, [first, going], read=lambda r: None)["result"], "wait")
        green = run(2, title, "success", "12", sha="new")
        j = judge(whole, [first, green], states)
        self.assertEqual((j["result"], j["kept"], j["again"]), ("pass", {"u2": 1, "u3": 1}, {}))
        j = judge(whole, [first, run(2, title, "failure", "12", sha="new")], states)
        self.assertEqual((j["result"], j["run"]["id"]), ("fail", 2))
        # the second try holds not all reds of the first: nothing passes without a proof
        less = run(2, android("u1,noaffected")["title"], "success", "12", sha="new")
        self.assertEqual(judge(whole, [first, less], states)["result"], "fail")
        # a part with no result in the first run, or beside a crash find, is not proven either
        for no in ({"u1": "red", "u2": "none", "u3": "green"}, {"u1": "red", "u3": "green"}):
            self.assertEqual(judge(whole, [first, less], {1: no})["result"], "fail")
        first = run(1, android()["title"], sha="new")  # a partial run never names what ran beside it: the lost one runs
        self.assertEqual(list(judge(android(), [first, less], states)["again"]), ["u9"])

    def test_a_green_second_try_ends_the_wait_for_every_older_run(self):
        # review 26 Dec 2026: the red first try of this push hid the older greens for ever (the real land.OldRuns.read)
        table = {1: RED1, 2: {"u1": "red", "u2": "green", "u3": "green"}, 3: {"u1": "green", "u2": "red"}}
        whole = land.phone_items({"broad": ["x"]}, KEY)[1]
        small = lambda rid, only, end, at: run(rid, android(only + ",noaffected")["title"], end, at, sha="new")  # noqa: E731
        repair = [self.old, small(2, "u1", "failure", "12"), small(3, "u1", "success", "13")]
        by_hand = [run(2, whole["title"], sha="new"), small(3, "u1,u2", "failure", "12"), small(4, "u2", "success", "13")]
        for item, runs, hit in ((android(), repair, FLOW1), (whole, repair, FLOW1), (whole, by_hand, (set(), ""))):
            for n in range(len(runs), 1, -1):
                old = land.OldRuns("mb", "new", "main", KEY, {land.QA_WF: runs[:n]})
                old.round_of = lambda sha: set(PARTS)
                with mock.patch.object(o, "states_of", side_effect=lambda r, lane, parts: table[r["id"]]):
                    j = judge(item, runs[:n], hit=hit, read=lambda r: old.read(r, "owner", PARTS))
                self.assertEqual(j["result"], "pass" if n == len(runs) else "fail", (item["title"], n))

    def test_no_third_try_and_no_small_try_without_a_proof(self):
        whole = land.phone_items({"broad": ["x"]}, KEY)[1]
        first = run(1, whole["title"])
        second = run(2, android("u1,noaffected")["title"], at="12")
        said = lambda states: lambda r, lane, parts: states  # noqa: E731
        for states in ({"u1": "red"}, {}):  # {} = the second run says nothing: still no third try
            self.assertEqual(o.small_try(second, [second, first], PARTS, said(states)), (None, "second"))
        self.assertEqual(o.small_try(first, [second, first], PARTS, said(RED1)), (None, "second"))  # asked two times
        # a red run of another push, or of the other phone, is no first try
        for other in (run(1, android(key=OLD)["title"]), run(1, android(prof="default")["title"])):
            self.assertEqual(o.small_try(second, [second, other], PARTS, said({"u1": "red"}))[0]["only"], "u1,noaffected")
        for states in ({}, {p: "green" for p in PARTS}):  # its logs say nothing, or name no red part
            self.assertEqual(o.small_try(first, [first], PARTS, said(states)), (None, ""))
        self.assertEqual(o.small_try(first, [first], [f"u{n}" for n in range(60)], said(RED1)), (None, ""))
        self.assertEqual(o.small_try(run(1, "Device QA (owner phone, api 34)"), [], PARTS, said(RED1)), (None, ""))
        self.assertEqual(o.small_try(run(1, ios(["ios-x"])["title"]), [], PARTS, said(RED1)), (None, ""))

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

    def test_a_red_part_that_ran_beside_the_named_ones_is_not_lost(self):
        # review 25 Dec 2026: the old run also ran u9 (piece 0-affected) and it was red; the repair run has noaffected
        old, states = self.old, {1: RED1 | {"u9": "red"}}
        j = judge(android(), [old], states, FLOW1)
        self.assertEqual((j["result"], j["item"]["inputs"]["only"]), ("missing", "u1,u9,noaffected"))
        new = run(2, j["item"]["title"], "success", "12", sha="new")
        self.assertEqual(judge(android(), [old, new], states, FLOW1)["result"], "pass")
        without = run(2, android("u1,noaffected")["title"], "success", "12", sha="new")
        self.assertEqual(judge(android(), [old, without], states, FLOW1)["result"], "missing")

    def test_too_many_parts_beside_the_named_ones_start_the_item_as_planned(self):
        many = {f"u{n}": "none" for n in range(10, 60)}
        j = judge(android(), [self.old], {1: RED1 | many}, FLOW1)
        self.assertEqual((j["result"], j["item"], j["kept"], sorted(j["again"])), ("missing", android(), {}, PARTS))

    def test_two_repairs_one_after_the_other(self):
        second = run(2, android("u1,noaffected", key="c" * 12)["title"], at="12", sha="b")
        j = judge(android(), [self.old, second], {1: RED1, 2: {"u1": "red"}}, FLOW1)
        self.assertEqual((j["kept"], list(j["again"])), ({"u2": 1, "u3": 1}, ["u1"]))
        third = run(3, android("u1,noaffected", key="d" * 12)["title"], at="13", sha="c")
        j = judge(android(), [self.old, second, third], {1: RED1, 2: {"u1": "red"}, 3: {"u1": "green"}})
        self.assertEqual((j["result"], j["kept"]), ("pass", {"u1": 3, "u2": 1, "u3": 1}))

    def test_a_cancelled_newest_run_hides_an_older_green(self):
        green, cut = run(1, android(key=OLD)["title"], "success", "09"), run(2, android(key="c" * 12)["title"], "cancelled")
        j = judge(android(), [green, cut], read=lambda r: o.states_of(r, "owner", PARTS))
        self.assertEqual((j["kept"], sorted(j["again"])), ({}, PARTS))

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
        for name in ("new-one.yaml", "seed.yaml", ".maestro/new-place/x.yaml", QA + "fixtures/u1.yaml"):
            self.assertIsNone(self.hit([name]), name)
        self.assertIsNone(self.hit(["ios-start.yaml"], lane="ios"))

    def test_a_deleted_flow_touches_only_its_old_callers(self):
        self.assertEqual(self.hit(["gone.yaml", "u3.yaml"], alive={QA + "u3.yaml"}), {"u3", "ua"})

    def test_a_common_flow_that_main_changed_keeps_nothing(self):
        self.assertIsNone(self.hit(["seed.yaml"], own=[]))
        self.assertIsNone(self.hit([".maestro/new-place/x.yaml"], own=[], lane="ios"))

    def test_the_iphone_plus_folder_touches_only_the_plus_part(self):
        # 26 Dec 2026: one repaired Plus flow would have started both Android rounds and every iPhone part again
        plus, names = ".maestro/ios/plus-life.yaml", ("ios-x", "ios-y", "ios-r899-plus")
        for own in (None, []):
            for lane in ("owner", "default"):
                self.assertEqual(self.hit([plus], own=own, lane=lane), set())
            self.assertEqual(self.hit([plus], own=own, lane="journeys", parts=("journeys",)), set())
            self.assertEqual(self.hit([plus], own=own, lane="ios", parts=names), {"ios-r899-plus"})
        self.assertEqual(self.hit([plus, "ios-y.yaml"], lane="ios", parts=names), {"ios-y", "ios-r899-plus"})
        self.assertEqual(self.hit([plus, "u3.yaml"]), {"u3", "ua"})
        self.assertIsNone(self.hit([plus, "ios-start.yaml"], lane="ios", parts=names))

    def test_a_deleted_flow_that_the_runner_still_names_touches_its_part(self):
        self.assertEqual(self.hit(["u3.yaml"], alive=set(), parts=("u1", "u3")), {"u3"})

    def test_an_unknown_flow_that_only_main_changed_is_no_reason_to_start_all(self):
        self.assertEqual(self.hit(["new-one.yaml"], own=[], parts=("u1", "u2")), set())


class ReadingAnOldRun(unittest.TestCase):
    title = android(key=OLD)["title"]

    def read(self, log, conclusion="failure", parts=PARTS):
        logs = log if isinstance(log, dict) else {"partial": log}
        return self.states({"partial": (parts, conclusion, logs["partial"])}, conclusion)

    def states(self, pieces, conclusion="failure", report=""):
        """pieces: {piece: (its parts, its job's end, its log)}"""
        o.pg._ROUNDS.clear()
        plan = '{"include": [%s]}' % ", ".join(
            '{"shard": "%s", "parts": "", "only": "%s", "extra": ""}' % (s, " ".join(ps)) for s, (ps, _, _) in pieces.items())
        jobs = [{"id": n, "name": n, "conclusion": "success"} for n in ("plan", "build")] + [
            {"id": s, "name": f"device-qa ({s})", "conclusion": c, "run_attempt": 1} for s, (_, c, _) in pieces.items()] + [
            {"id": "report", "name": "report", "conclusion": "failure"}]
        texts = {"plan": plan, "report": report} | {s: log for s, (_, _, log) in pieces.items()}
        with mock.patch.object(o.pg, "run_jobs", lambda rid: jobs), \
                mock.patch.object(o.pg, "job_log", lambda jid: texts[jid]), \
                mock.patch.object(o.pg, "job_log_or_none", lambda j: texts[j["id"]]):
            return o.states_of(run(1, self.title, conclusion), "owner", PARTS)

    def test_a_run_of_several_pieces_keeps_the_greens_of_each(self):
        # review 25 Dec 2026: a part was "none" in the pieces that did not hold it, so nothing at all was kept
        ok = "[qa] PART %s PASSED on its first try\n" + GREEN_END
        got = self.states({"partial": (["u1"], "success", ok % "U1"), "partial-2": (["u2"], "success", ok % "U2"),
                           "0-affected": (["u9"], "failure", "[qa] PART U9 FAILED TWICE\n" + GREEN_END)})
        self.assertEqual(got, {"u1": "green", "u2": "green", "u9": "red"})

    def test_a_red_part_the_runner_put_first_by_itself_is_seen(self):
        log = "[qa] PART A FAILED\n[qa] PART U1 PASSED on its first try\n[qa] PART U2 FAILED TWICE\n" + GREEN_END
        self.assertEqual(self.states({"partial": (["u1", "u2"], "failure", log)}), {"u1": "green", "u2": "red", "a": "red"})

    def test_too_many_resets_prove_nothing(self):
        self.assertEqual(self.states({"partial": (PARTS, "failure", self.LOG + GREEN_END)},
                                     report="3 start-state resets in this round (more than 2)"), {})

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
            return mock.patch.object(o.pg, "round_reader", mock.Mock(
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

    def test_a_lock_or_a_code_test_beside_the_repair_is_the_same_app(self):
        # 25 Dec 2026: most repairs of a wrong test come with a lint rule or a code test, and each of them started the
        # whole round again. A script that a phone run uses, also through another script, still does.
        self.g("checkout", "-q", "--detach", self.base)
        base = self.save({".github/workflows/qa-device.yml": "run: python3 scripts/ci/shards.py\n",
                          ".github/workflows/ci.yml": "run: python3 scripts/ci/lint.py\n",
                          QA + "run-device-qa.sh": "python3 ../../scripts/ci/label.py\n",
                          "scripts/ci/shards.py": "import os, deep\n# not a use: lint.py\n",
                          "scripts/ci/deep.py": "RUN = ['by_name.py']\n", "scripts/ci/by_name.py": "1\n",
                          "scripts/ci/label.py": "import test_faults\n", "scripts/ci/lint.py": "1\n",
                          "scripts/ci/test_faults.py": "1\n",
                          "scripts/ci/test_lint.py": "import lint\n"})
        old = self.save({"apps/mobile/src/a.ts": "2\n", QA + "u1.yaml": "wrong\n"})
        fix = {QA + "u1.yaml": "right\n"}
        for more, same in (({"scripts/ci/lint.py": "2\n", "scripts/ci/test_lint.py": "import lint  # 2\n",
                             "scripts/ci/brand_new_lint.py": "1\n", "apps/mobile/test/a.test.ts": "1\n"}, True),
                           ({"scripts/ci/deep.py": "2\n"}, False),
                           ({"scripts/ci/by_name.py": "2\n"}, False),
                           ({"scripts/ci/label.py": "2\n"}, False),
                           ({"scripts/ci/test_faults.py": "2\n"}, False),
                           ({"scripts/ci/list.json": "{}\n"}, False)):
            self.g("checkout", "-q", "--detach", old)
            self.assertIs(self.runs(base, self.save({**fix, **more})).same(run(1, "t", sha=old)), same, more)

    def test_a_branch_that_changes_only_flows_keeps_its_greens_too(self):
        self.g("checkout", "-q", "--detach", self.base)
        old = self.save({QA + "u1.yaml": "wrong\n"})
        x = self.runs(self.base, self.save({QA + "u1.yaml": "right\n"}))
        self.assertTrue(x.same(run(1, "t", sha=old)))
        self.assertFalse(x.same(run(1, "t", sha=self.old)))   # that push changed the app
        self.assertFalse(x.same(run(1, "t", sha=self.base)))  # nothing of the branch is in it

    def test_a_changed_picture_or_a_changed_space_is_another_app(self):
        with open("apps/mobile/p.png", "wb") as f:
            f.write(b"\0one")
        first = self.save({QA + "u1.yaml": "a\n"})
        self.assertTrue(self.runs(self.base, self.save({QA + "u1.yaml": "b\n"})).same(run(1, "t", sha=first)))
        with open("apps/mobile/p.png", "wb") as f:
            f.write(b"\0two")
        self.assertFalse(self.runs(self.base, self.save({QA + "u1.yaml": "c\n"})).same(run(1, "t", sha=first)))
        self.g("checkout", "-q", "--detach", self.old)
        x = self.runs(self.base, self.save({"apps/mobile/src/a.ts": "2 \n"}))
        self.assertFalse(x.same(run(1, "t", sha=self.old)))

    def test_a_network_fault_never_reads_as_another_app(self):
        # review 25 Dec 2026: "not the same app" cancels a run that still goes, so a fault must stop the branch instead
        x, r = self.runs(self.base, self.old), run(1, "t", sha="f" * 40)
        self.g("remote", "add", "origin", "http://127.0.0.1:9/none")
        self.assertRaises(land.LandError, x.same, r)

    def test_a_whole_round_proves_only_the_parts_it_had(self):
        lists = 'SHARDS = [("1", "u1 u2"), ("2", "none")]\nUAT_SPLIT = {"2": "u7"}\nGATE_SPLIT = {}\n'
        sha = self.save({"scripts/ci/qa_shards.py": lists})
        x = self.runs(self.base, sha)
        self.assertEqual(x.round_of(sha), {"u1", "u2", "u7"})
        r = run(1, "Device QA (owner phone, api 34) [land aaaaaaaaaaaa]", "success", sha=sha)
        self.assertEqual(set(x.read(r, "owner", PARTS)), {"u1", "u2"})
        self.assertIsNone(o.round_parts("SHARDS = make()"))

    def test_few_calls_left_reads_no_red_run(self):
        x, old = self.runs(self.base, self.old), run(1, android(key=OLD)["title"])
        with mock.patch.dict(land.API, left=250), mock.patch.object(o, "states_of") as reader:
            self.assertIsNone(x.read(old, "owner", PARTS))
        reader.assert_not_called()

    def test_a_log_costs_a_call(self):
        x, old = self.runs(self.base, self.old), run(1, android(key=OLD)["title"])
        with mock.patch.dict(land.API, left=900, calls=0), mock.patch.object(o.pg, "api_bytes", lambda p: b""), \
                mock.patch.object(o, "states_of", lambda *a: o.pg.job_log(1) and {} or {}):
            x.read(old, "owner", PARTS)
            self.assertEqual((land.API["calls"], land.API["left"]), (1, 899))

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
        x.runs = {"w": [old, run(2, ios(["ios-x"])["title"], at="12", status="in_progress")]}
        with mock.patch.object(o, "states_of", return_value=RED1) as reader:
            x.read(old, "owner", PARTS)
        self.assertTrue(reader.called)  # another phone's run says nothing about this one


class TheRealFlowMap(unittest.TestCase):
    def test_only_the_plus_step_uses_the_iphone_plus_folder(self):
        root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(o.__file__))))

        def read(p):
            with open(os.path.join(root, p), encoding="utf-8", errors="replace") as f:
                return "\n".join(x for x in f.read().split("\n") if not x.lstrip().startswith("#"))
        steps = [s for s in read(".github/workflows/ios.yml").split("\n      - name:") if o.PLUS_FLOWS in s]
        self.assertEqual(len(steps), 1)
        self.assertRegex(steps[0], r"(?m)^        if: .*ios-r899-plus")
        qa = os.path.join(root, "apps", "mobile", "qa")
        others = [".github/workflows/qa-device.yml", ".github/workflows/qa-journeys.yml"] + [
            "apps/mobile/qa/" + n for n in os.listdir(qa) if n.endswith((".yaml", ".sh", ".py", ".js", ".mjs"))]
        self.assertGreater(len(others), 100)
        self.assertEqual([p for p in others if ".maestro/ios" in read(p)], [])
        import flows_to_check as ftc
        plus = set(ftc.part_flows()["ios"][o.PLUS_PART])
        called = set()
        folder = os.path.join(root, *o.PLUS_FLOWS.strip("/").split("/"))
        for n in os.listdir(folder):
            if n.endswith(".yaml"):
                called |= set(re.findall(r"apps/mobile/qa/([\w.-]+\.yaml)", read(o.PLUS_FLOWS + n)))
        self.assertTrue(called)
        self.assertEqual(called - plus, set())  # a shared step that the Plus flows use touches the Plus part too

    def test_every_tool_with_the_name_of_a_test_is_known(self):
        # 26 Dec 2026: test_faults.py is a tool that the phone runs use; by its name it counted as a test of ci.yml
        here, used = os.path.dirname(os.path.abspath(o.__file__)), set()
        for n in os.listdir(here):
            if n.endswith(".py") and not n.startswith("test_"):
                with open(os.path.join(here, n), encoding="utf-8") as f:
                    used |= set(re.findall(r"^\s*(?:import|from) (test_\w+)", f.read(), re.M))
        self.assertEqual(used, o.TOOLS)

    def test_every_whole_round_part_and_trial_is_in_the_map(self):
        import flows_to_check as ftc
        import qa_shards
        got = ftc.part_flows()
        self.assertEqual(set(qa_shards.whole_round_parts()) - set(got["android"]), set())
        self.assertEqual(set(got["ios"]), set(ftc.IOS_TRIAL))
        self.assertIn("ios-r917-join.yaml", got["ios"]["ios-r917"])
        self.assertTrue(got["journeys"])
        self.assertIn("uat-f1.yaml", got["android"]["uf"])  # started inside uat_wp4b(), one part on a line
        self.assertNotIn("uat-f1.yaml", got["outside_android"])
        self.assertEqual(o.CHAIN, ftc.CHAIN)
        self.assertTrue(set(got["android"]["b"]) <= set(got["android"]["r"]))  # r starts from what b leaves behind
        with open(qa_shards.__file__, encoding="utf-8") as f:
            self.assertEqual(o.round_parts(f.read()), qa_shards.whole_round_parts())


if __name__ == "__main__":
    unittest.main()
