#!/usr/bin/env python3
"""Self-tests for scripts/ci/run_end.py and its wiring (R-1077, openspec/changes/robot-starts-after-phones).
No network, no git: made-up runs and answers, and the workflow files as they are in this checkout.

Run: python3 -m unittest discover -s scripts/ci -p 'test_run_end.py'   (ci.yml runs it)
"""
import io
import os
import sys
import unittest
import urllib.error

import yaml

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import run_end as re_  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
BOT = "github-actions[bot]"


def wf(name):
    with open(os.path.join(ROOT, ".github", "workflows", name), encoding="utf-8") as f:
        return yaml.safe_load(f)


def on(doc):
    return doc.get("on", doc.get(True)) or {}


def http(code):
    return urllib.error.HTTPError("u", code, "x", {}, io.BytesIO(b""))


class Plan(unittest.TestCase):
    L = lambda self, r, a="1": ("land.yml", {"after_run": r, "attempt": a})  # noqa: E731
    F = lambda self, r, a="1": ("fix-me.yml", {"run_id": r, "attempt": a})  # noqa: E731
    C = lambda self, r, a="1": ("qa-cloud-retry.yml", {"run_id": r, "attempt": a})  # noqa: E731

    def test_a_robot_phone_run_on_a_land_branch_that_failed(self):
        self.assertEqual(re_.plan("qa-device.yml", "land/x", BOT, 7, True), [self.L("7"), self.F("7"), self.C("7")])
        self.assertEqual(re_.plan("qa-device.yml", "land/x", BOT, 7, True, attempt="2"),
                         [self.L("7", "2"), self.F("7", "2"), self.C("7", "2")])

    def test_a_nightly_on_main_that_passed_gets_the_fix_list_only(self):
        self.assertEqual(re_.plan("qa-device.yml", "main", BOT, 8, False), [self.F("8")])

    def test_a_cancelled_run_gets_no_fix_list(self):
        # critic C1: fix-me reads only green or red runs; the robot still hears of a cancelled land run
        self.assertEqual(re_.plan("qa-device.yml", "land/x", BOT, 9, False, cancelled=True), [self.L("9")])
        self.assertEqual(re_.plan("qa-device.yml", "main", BOT, 9, False, cancelled=True), [])
        self.assertEqual(re_.plan("qa-device.yml", "main", BOT, 9, True, cancelled=True), [self.F("9"), self.C("9")])

    def test_iphone_runs_wake_the_robot_the_fix_list_sweep_and_the_cloud_re_run(self):
        # landing-train H: the end of each iPhone run starts the fix-me sweep at once
        S = lambda r: ("fix-me.yml", {"run_id": r, "attempt": "1", "sweep": "true"})  # noqa: E731
        self.assertEqual(re_.plan("ios.yml", "land/x", BOT, 9, True), [self.L("9"), S("9"), self.C("9")])
        self.assertEqual(re_.plan("ios.yml", "land/x", BOT, 9, False), [self.L("9"), S("9")])
        self.assertEqual(re_.plan("ios.yml", "main", BOT, 8, False), [S("8")])  # the nightly
        # negative: a cancelled run starts no sweep
        self.assertEqual(re_.plan("ios.yml", "land/x", BOT, 9, False, cancelled=True), [self.L("9")])
        # negative: a person's run gets GitHub's own workflow_run event
        self.assertEqual(re_.plan("ios.yml", "land/x", "aucksy", 9, True), [])

    def test_journeys_runs_wake_the_robot_and_the_cloud_re_run_but_not_the_fix_list(self):
        self.assertEqual(re_.plan("qa-journeys.yml", "land/x", BOT, 9, True), [self.L("9"), self.C("9")])
        self.assertEqual(re_.plan("qa-journeys.yml", "land/x", BOT, 9, False), [self.L("9")])

    def test_a_robot_build_check_wakes_only_the_robot(self):
        self.assertEqual(re_.plan("ci.yml", "land/x", BOT, 5, True), [self.L("5")])
        # R-1076 and critic C3: every robot check of main may free a branch that waits for main, green or red
        self.assertEqual(re_.plan("ci.yml", "main", BOT, 6, False), [self.L("6")])
        self.assertEqual(re_.plan("ci.yml", "main", BOT, 6, True), [self.L("6")])

    def test_the_release_check_on_a_tag_starts_nothing(self):
        # critic B3: phone_gate.py starts ci.yml on the v* tag with the workflow key: told, nothing to start
        self.assertEqual(re_.plan("ci.yml", "v1.2.3", BOT, 4, False), [])
        self.assertEqual(re_.plan("ci.yml", "release/x", BOT, 4, True), [])

    def test_his_case_a_person_s_run_never_gets_them_twice(self):
        # A person's run gets GitHub's own workflow_run event (fix-me, cloud re-run, robot): nothing more from here.
        for f in re_.TOLD_FILES:
            for b in ("land/x", "main"):
                self.assertEqual(re_.plan(f, b, "aucksy", 1, True), [], (f, b))

    def test_it_never_starts_a_test_run(self):
        # R-927 (qa-device.yml runs start only through qa_dispatch.py and the robot): no loop, no new test run.
        for f in re_.TOLD_FILES + ("other.yml",):
            for b in ("land/x", "main", "release", "v1.0.0"):
                for failed in (True, False):
                    for w, _ in re_.plan(f, b, BOT, 1, failed):
                        self.assertIn(w, re_.STARTED)
                        self.assertNotIn(w, re_.TOLD_FILES)
        self.assertEqual(re_.plan("other.yml", "land/x", BOT, 1, True), [])


class Start(unittest.TestCase):
    def test_started_with_its_inputs(self):
        sent = []
        ok, line = re_.start("o/r", "land.yml", {"after_run": "7"}, lambda p, b: sent.append((p, b)), lambda s: None)
        self.assertTrue(ok, line)
        self.assertEqual(sent, [("/repos/o/r/actions/workflows/land.yml/dispatches",
                                 {"ref": "main", "inputs": {"after_run": "7"}})])

    def test_a_refusal_is_not_tried_again(self):
        # critic C2: a 4xx (a wrong input, no right) is a wiring fault: one try, then the warning with the command
        sent = []

        def post(p, b):
            sent.append(b)
            raise http(422)
        ok, line = re_.start("o/r", "land.yml", {"after_run": "7"}, post, lambda s: None)
        self.assertFalse(ok)
        self.assertIn("GitHub 422", line)
        self.assertEqual(len(sent), 1)

    def test_tell_keeps_inside_its_time(self):
        # critic B1: 3 helpers, each slow, never run past the budget
        clock = iter(range(0, 10 ** 6, 40))
        sent = []

        def post(p, b):
            sent.append(b)
            raise urllib.error.URLError("slow")
        env = {"GITHUB_RUN_ID": "7", "WORKFLOW_FILE": "qa-device.yml", "GITHUB_REF_NAME": "land/x",
               "GITHUB_ACTOR": BOT, "RUN_FAILED": "true", "GITHUB_REPOSITORY": "o/r"}
        lines = re_.tell(env, post, lambda s: None, lambda: next(clock), budget_s=90)
        self.assertLessEqual(len(sent), 3)
        self.assertEqual(len(lines), 4)  # the run line and 3 warnings

    def test_a_start_that_keeps_failing_is_a_warning_with_the_command(self):
        slept = []

        def post(p, b):
            raise http(500)
        ok, line = re_.start("o/r", "fix-me.yml", {"run_id": "7"}, post, slept.append)
        self.assertFalse(ok)
        self.assertTrue(line.startswith("::warning::"), line)
        self.assertIn("gh workflow run fix-me.yml --ref main -f run_id=7", line)
        self.assertEqual(len(slept), 2)  # 3 tries, 10 s apart

    def test_a_network_fault_is_a_warning_too(self):
        def post(p, b):
            raise urllib.error.URLError("down")
        ok, line = re_.start("o/r", "land.yml", {"after_run": "7"}, post, lambda s: None)
        self.assertFalse(ok)
        self.assertIn("::warning::", line)

    def test_tell_never_raises_and_says_what_it_did(self):
        env = {"GITHUB_RUN_ID": "7", "WORKFLOW_FILE": "qa-device.yml", "GITHUB_REF_NAME": "land/x",
               "GITHUB_ACTOR": BOT, "RUN_FAILED": "false", "GITHUB_REPOSITORY": "o/r"}

        def post(p, b):
            raise http(500)
        lines = re_.tell(env, post, lambda s: None)
        self.assertEqual(len(lines), 3)  # the run line, land.yml, fix-me.yml
        self.assertTrue(all(ln.startswith("::warning::") for ln in lines[1:]), lines)
        person = re_.tell(dict(env, GITHUB_ACTOR="aucksy"), post, lambda s: None)
        self.assertIn("nothing to start", person[-1])
        # critic B5: a person's run re-run by the cloud re-run (workflow key) gets no event: it is told
        rerun = re_.tell(dict(env, GITHUB_ACTOR="aucksy", GITHUB_TRIGGERING_ACTOR=BOT, GITHUB_RUN_ATTEMPT="2"), post,
                         lambda s: None)
        self.assertEqual(len(rerun), 3)
        self.assertIn("try 2", rerun[0])


class Wait(unittest.TestCase):
    def test_waits_until_the_run_has_finished(self):
        seq = iter([{"status": "in_progress"}, {"status": "queued"}, {"status": "completed", "conclusion": "failure"}])
        done, concl, line = re_.wait("7", lambda r: next(seq), 600, lambda s: None, lambda: 0)
        self.assertEqual((done, concl), (True, "failure"), line)

    def test_an_unreadable_answer_is_asked_again(self):
        seq = iter([OSError("reset"), {"status": "completed", "conclusion": "success"}])

        def fetch(r):
            v = next(seq)
            if isinstance(v, Exception):
                raise v
            return v
        self.assertEqual(re_.wait("7", fetch, 600, lambda s: None, lambda: 0)[:2], (True, "success"))

    def test_a_newer_try_already_going_is_left_to_its_own_end(self):
        # critic A1: the cloud re-run started try 2 before fix-me asked: do not wait 15 minutes, do not go red
        done, concl, line = re_.wait("7", lambda r: {"status": "in_progress", "run_attempt": 2}, 900, lambda s: None,
                                     lambda: 0, attempt="1")
        self.assertEqual((done, concl), (False, "newer"), line)
        self.assertIn("try 2 is going", line)
        done, concl, _ = re_.wait("7", lambda r: {"status": "completed", "conclusion": "success", "run_attempt": 2},
                                  900, lambda s: None, lambda: 0, attempt="1")
        self.assertEqual((done, concl), (True, "success"))
        seq = iter([{"status": "in_progress", "run_attempt": 1}, {"status": "completed", "conclusion": "failure",
                                                                  "run_attempt": 1}])
        self.assertEqual(re_.wait("7", lambda r: next(seq), 900, lambda s: None, lambda: 0, attempt="1")[:2],
                         (True, "failure"))

    def test_a_refused_read_stops_at_once(self):
        # critic B2: a 403 (API budget) or 404 (a wrong id) is not asked again every 15 s
        asked = []

        def fetch(r):
            asked.append(r)
            raise http(403)
        done, concl, line = re_.wait("7", fetch, 900, lambda s: None, lambda: 0)
        self.assertFalse(done)
        self.assertEqual(len(asked), 1)
        self.assertIn("GitHub 403", line)

    def test_gives_up_after_max(self):
        clock = iter(range(0, 10 ** 6, 100))
        done, concl, line = re_.wait("7", lambda r: {"status": "in_progress"}, 300, lambda s: None, lambda: next(clock))
        self.assertFalse(done)
        self.assertIn("has not finished after 300 s", line)


class Wiring(unittest.TestCase):
    """The workflows really do what plan() assumes. A new job added to a told workflow must be added to its
    tell-robot job's needs, or tell-robot would not run last."""

    def test_every_told_workflow_ends_with_tell_robot_after_every_other_job(self):
        for f in re_.TOLD_FILES:
            jobs = wf(f)["jobs"]
            self.assertIn("tell-robot", jobs, f)
            t = jobs["tell-robot"]
            self.assertEqual(set(t["needs"]), set(jobs) - {"tell-robot"},
                             f"{f}: add every new job to tell-robot's needs, so it runs last")
            cond = t["if"]
            for s in ("always()", "github.actor == 'github-actions[bot]'", "github.triggering_actor == 'github-actions[bot]'",
                      "github.event_name != 'schedule'", f"/.github/workflows/{f}@"):
                self.assertIn(s, cond, f)
            self.assertIs(t.get("continue-on-error"), True, f"{f}: tell-robot must never turn the run red")
            self.assertEqual(t["permissions"].get("actions"), "write", f)
            step = t["steps"][-1]
            self.assertTrue(step.get("continue-on-error"), f)
            self.assertEqual(step["env"]["WORKFLOW_FILE"], f)
            self.assertEqual(step["env"]["RUN_FAILED"], "${{ contains(needs.*.result, 'failure') }}")
            self.assertEqual(step["env"]["RUN_CANCELLED"], "${{ contains(needs.*.result, 'cancelled') }}")
            self.assertEqual(step["run"].strip(), "python3 scripts/ci/run_end.py tell")

    def test_every_workflow_that_waits_for_a_told_run_can_be_started_by_tell(self):
        # R-1077 stage fix (gap type TOKEN-RUN-SILENT): GitHub raises no workflow_run event for a run the workflow key
        # started, so a workflow that listens for the end of a told workflow must also be one tell starts.
        told = {wf(f)["name"] for f in re_.TOLD_FILES}
        for path in sorted(os.listdir(os.path.join(ROOT, ".github", "workflows"))):
            if not path.endswith(".yml"):
                continue
            d = wf(path)
            trig = on(d)
            listens = set((trig.get("workflow_run") or {}).get("workflows") or []) if isinstance(trig, dict) else set()
            if listens & told:
                self.assertIn(path, re_.STARTED, f"{path} waits for {sorted(listens & told)}: add it to run_end.plan "
                                                 "and STARTED, or it never sees a run the robot started")

    def test_what_tell_starts_takes_the_inputs_it_sends(self):
        # The R-1067 crash (17 Dec 2026): GitHub refuses a start whose input the workflow does not declare.
        sent = {}
        for f in re_.TOLD_FILES:
            for w, inputs in re_.plan(f, "land/x", BOT, 1, True):
                sent.setdefault(w, set()).update(inputs)
        self.assertEqual(set(sent), set(re_.STARTED))
        for w, keys in sent.items():
            declared = (on(wf(w)).get("workflow_dispatch") or {}).get("inputs") or {}
            self.assertTrue(keys <= set(declared), f"{w} declares {sorted(declared)}, tell sends {sorted(keys)}")

    def test_the_robot_waits_for_the_run_and_stays_one_at_a_time(self):
        d = wf("land.yml")
        self.assertEqual(d["concurrency"], {"group": "land", "cancel-in-progress": False})
        a = on(d)["workflow_dispatch"]["inputs"]["after_run"]
        self.assertFalse(a.get("required"))
        steps = d["jobs"]["land"]["steps"]
        names = [s.get("name") for s in steps]
        i = names.index("Wait for the run that started this robot (R-1077)")
        self.assertLess(i, names.index("Land what is green"))
        self.assertIn("run_end.py wait \"$AFTER_RUN\" --max 300", steps[i]["run"])
        self.assertNotIn("--strict", steps[i]["run"])  # the robot sweeps even when the run is slow to finish

    def test_fix_me_and_the_cloud_re_run_read_only_a_finished_run(self):
        for f, ends, step in (("fix-me.yml", "success,failure", "Record the run on the fix-me list"),
                              ("qa-cloud-retry.yml", "failure",
                               "Label every red job; re-run once when all of them are the cloud machine")):
            d = wf(f)
            self.assertIn("run_id", on(d)["workflow_dispatch"]["inputs"], f)
            steps = next(iter(d["jobs"].values()))["steps"]
            names = [s.get("name") for s in steps]
            w = steps[names.index("Wait until the run has finished (R-1077)")]
            self.assertIn(f"--strict --ends {ends}", w["run"], f)
            self.assertEqual(w["env"]["RUN_ID"], "${{ github.event.workflow_run.id || inputs.run_id }}", f)
            self.assertEqual(w["env"]["ATTEMPT"], "${{ github.event.workflow_run.run_attempt || inputs.attempt }}", f)
            self.assertIn('--attempt "$ATTEMPT"', w["run"], f)  # critic A1
            r = steps[names.index(step)]
            self.assertEqual(r.get("if"), "steps.done.outputs.go == 'true'", f)
            self.assertEqual(r["env"]["RUN_ID"], "${{ github.event.workflow_run.id || inputs.run_id }}", f)
            self.assertLess(names.index("Wait until the run has finished (R-1077)"), names.index(step), f)
        retry = wf("qa-cloud-retry.yml")
        self.assertIn("inputs.run_id", retry["concurrency"]["group"])
        self.assertTrue(retry["jobs"]["rerun"]["if"].startswith("github.event_name == 'workflow_dispatch' || ("))


if __name__ == "__main__":
    unittest.main()
