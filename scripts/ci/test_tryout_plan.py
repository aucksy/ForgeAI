"""The try-out plan: which phone tests a lab/ round runs (R-1099 12a A1.2; tasks 1.3, 1.4, 1.15).

Hand-made inputs only (no git, no network); seconds.
"""
import contextlib
import io
import json
import os
import re
import sys
import unittest
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import flows_to_check  # noqa: E402


class PlannerKeys(unittest.TestCase):
    """Task 1.3: flows_to_check.py --json gains "flows" and "specs", additive."""

    def test_json_keeps_every_old_key_and_adds_flows_and_specs(self):
        rep = {"base": "b", "head": "h", "files": ["apps/mobile/src/x.ts"],
               "flows": {"uat-z.yaml": ["word"], "uat-a.yaml": ["file"]}, "broad": ["apps/mobile/src/x.ts"],
               "specs": {"apps/dashboard/e2e/b.spec.mjs": "w", "apps/dashboard/e2e/a.spec.mjs": "w"},
               "parts": ["a", "uat"], "ios": ["ios-r1"], "unmapped": []}
        out = io.StringIO()
        with mock.patch.object(flows_to_check, "report", lambda *a, **k: rep), \
                mock.patch.object(flows_to_check, "git", lambda *a, **k: "h\n"), \
                mock.patch.object(flows_to_check, "journeys_reached", lambda *a, **k: {"J2": [], "J1": []}), \
                contextlib.redirect_stdout(out):
            rc = flows_to_check.main(["flows_to_check.py", "--base", "b", "--head", "h", "--json"])
        self.assertEqual(rc, 0)
        got = json.loads(out.getvalue())
        before = {"parts": ["a", "uat"], "broad": ["apps/mobile/src/x.ts"], "ios": ["ios-r1"], "journeys": ["J1", "J2"]}
        for k, v in before.items():
            self.assertEqual(got[k], v, k)
        self.assertEqual(got["flows"], ["uat-a.yaml", "uat-z.yaml"])
        self.assertEqual(got["specs"], ["apps/dashboard/e2e/a.spec.mjs", "apps/dashboard/e2e/b.spec.mjs"])
        self.assertEqual(set(got), set(before) | {"flows", "specs"})


def _plan(changed=(), affected=(), pmap=None, callers=None, tools=(), ios_callers=None, trial_of=lambda n: None,
          refuse=lambda p: None, pick_parts=None, is_ios=None, ios_affected=()):
    import tryout_plan as P
    return P.plan(list(changed), list(affected), pmap or {}, callers or {}, list(tools), ios_callers or {}, trial_of,
                  ios_affected=list(ios_affected), refuse=refuse, pick_parts=pick_parts, is_ios=is_ios)


class Selection(unittest.TestCase):
    """Task 1.4: one case per spec scenario, hand-made inputs."""

    def test_pure_helpers(self):
        import tryout_plan as P
        ns = "A\tapps/mobile/qa/uat-new.yaml\nM\t.maestro/ios/sub/ios-x.yaml\nD\tapps/mobile/qa/gone.yaml\n" \
             "M\tapps/mobile/src/a.ts\nA\tapps/mobile/qa/notes.md\n"
        self.assertEqual(P.new_and_changed(ns), [".maestro/ios/sub/ios-x.yaml", "apps/mobile/qa/uat-new.yaml"])
        steps = [{"label": "T1 a", "line": 4, "end_line": 6}, {"label": "T2 b", "line": 7}, {"label": "T3", "line": 9}]
        self.assertEqual(P.changed_steps([5, 9], steps), ["T1 a", "T3"])
        self.assertEqual(P.hunk_lines("@@ -3,0 +4,2 @@\n+a\n+b\n@@ -10 +12 @@\n-x\n+y\n"), [4, 5, 12])

    def test_a_new_flow_runs_in_its_part(self):
        out = _plan(changed=["apps/mobile/qa/uat-new.yaml"], pmap={"uat-new.yaml": {"u9"}})
        self.assertEqual(out["android_flows"], ["apps/mobile/qa/uat-new.yaml"])
        self.assertEqual(out["android_parts"], ["u9"])
        self.assertFalse(out["whole_android"])
        self.assertEqual(out["whole_files"], [])

    def test_output_keys_exactly(self):
        self.assertEqual(list(_plan()), ["android_parts", "android_flows", "ios_trials", "ios_flows", "whole_android",
                                         "whole_files", "whole_ios_sub", "code", "refused", "changed_steps",
                                         "lane_changed"])

    def test_a_shared_step_with_7_callers_in_4_parts(self):
        callers = {"c1.yaml": 5, "c2.yaml": 4, "c3.yaml": 4, "c4.yaml": 3, "c5.yaml": 2, "c6.yaml": 1, "c7.yaml": 1}
        pmap = {"c1.yaml": {"p1"}, "c2.yaml": {"p1"}, "c3.yaml": {"p2"}, "c4.yaml": {"p2"}, "c5.yaml": {"p3"},
                "c6.yaml": {"p4"}, "c7.yaml": {"p4"}, "sub-x.yaml": {"p1"}}
        out = _plan(changed=["apps/mobile/qa/sub-x.yaml"], pmap=pmap, callers={"sub-x.yaml": callers},
                    affected=list(callers))
        stage1 = [f for f in out["android_flows"] if f != "apps/mobile/qa/sub-x.yaml"]
        self.assertEqual(stage1, ["apps/mobile/qa/c1.yaml", "apps/mobile/qa/c3.yaml", "apps/mobile/qa/c5.yaml",
                                  "apps/mobile/qa/c6.yaml"])
        self.assertTrue(out["whole_android"])
        self.assertEqual(out["whole_files"], ["apps/mobile/qa/sub-x.yaml"])

    def test_a_shared_step_with_2_callers_in_1_part(self):
        import tryout_plan as P
        self.assertEqual(P.stage1_callers({"b.yaml": 1, "a.yaml": 1}, {"a.yaml": "p", "b.yaml": "p"}),
                         ["a.yaml", "b.yaml"])
        out = _plan(changed=["apps/mobile/qa/sub-y.yaml"], callers={"sub-y.yaml": {"a.yaml": 1, "b.yaml": 1}},
                    pmap={"a.yaml": {"p"}, "b.yaml": {"p"}, "sub-y.yaml": {"p"}})
        self.assertEqual(len([f for f in out["android_flows"] if "sub-y" not in f]), 2)

    def test_five_at_most_and_three_at_least(self):
        import tryout_plan as P
        many = {f"c{i}.yaml": 10 - i for i in range(8)}
        self.assertEqual(len(P.stage1_callers(many, {c: c for c in many})), 5)
        one_part = {f"c{i}.yaml": 10 - i for i in range(6)}
        self.assertEqual(P.stage1_callers(one_part, {c: "p" for c in one_part}), ["c0.yaml", "c1.yaml", "c2.yaml"])

    def test_a_phone_test_tool_edit(self):
        import land
        tool = land.PHONE_TOOLS[1]
        out = _plan(tools=[tool])
        self.assertTrue(out["whole_android"])
        self.assertEqual(out["whole_files"], [tool])

    def test_an_untouched_flow_is_absent(self):
        out = _plan(changed=["apps/mobile/qa/uat-new.yaml"], pmap={"uat-new.yaml": {"u9"}, "uat-old.yaml": {"u1"}})
        self.assertNotIn("apps/mobile/qa/uat-old.yaml", out["android_flows"])
        self.assertEqual(out["android_parts"], ["u9"])

    def test_an_app_change_that_affects_old_flows(self):
        out = _plan(affected=["uat-old.yaml"], pmap={"uat-old.yaml": {"u1"}})
        self.assertEqual(out["android_flows"], ["apps/mobile/qa/uat-old.yaml"])

    def test_a_part_that_leans_on_an_earlier_part(self):
        # TF-027: part D checks the Treadmill Run part C logs, so C runs with D (flows_to_check.pick_parts).
        out = _plan(changed=["apps/mobile/qa/phase3-d.yaml"], pmap={"phase3-d.yaml": {"d"}},
                    pick_parts=flows_to_check.pick_parts)
        self.assertIn("c", out["android_parts"])
        self.assertIn("d", out["android_parts"])

    def test_an_iphone_shared_step_in_the_android_folder(self):
        # TF-120 replay (task 1.5): sub-ios-inuse-close.yaml sits in apps/mobile/qa and only iPhone flows run it;
        # the first plan read it and its callers as Android flows with no part.
        ios_names = {"sub-ios-x.yaml", "ios-a.yaml"}
        out = _plan(changed=["apps/mobile/qa/sub-ios-x.yaml"], affected=["ios-a.yaml"],
                    callers={"sub-ios-x.yaml": {"ios-a.yaml": 1}},
                    ios_callers={"apps/mobile/qa/sub-ios-x.yaml": ["apps/mobile/qa/ios-a.yaml"]},
                    trial_of={"ios-a.yaml": "ios-r1"}.get, is_ios=lambda n: n in ios_names)
        self.assertFalse(out["whole_android"])
        self.assertEqual(out["refused"], [])
        self.assertEqual(out["android_flows"], [])
        self.assertEqual(out["ios_flows"], ["apps/mobile/qa/sub-ios-x.yaml"])
        self.assertEqual(out["whole_ios_sub"], ["apps/mobile/qa/ios-a.yaml"])
        self.assertIn("ios-r1", out["ios_trials"])

    def test_iphone_flows_and_shared_steps(self):
        trial = {"ios-a.yaml": "ios-r1"}.get
        out = _plan(changed=[".maestro/ios/ios-a.yaml", ".maestro/ios/ios-sub.yaml"], trial_of=trial,
                    ios_callers={".maestro/ios/ios-sub.yaml": [".maestro/ios/ios-a.yaml", ".maestro/ios/ios-b.yaml"]})
        self.assertEqual(out["ios_flows"], [".maestro/ios/ios-a.yaml", ".maestro/ios/ios-sub.yaml"])
        self.assertEqual(out["whole_ios_sub"], [".maestro/ios/ios-b.yaml"])
        self.assertEqual(out["ios_trials"], ["ios-r1", "ios-tryout"])
        self.assertEqual(out["android_flows"], [])


class VersionLine(unittest.TestCase):
    """Task 1.5, decision (10) A (testing chat, 19 Dec 2026): a change to the version line of apps/mobile/app.json
    counts as a change to the What's new code (the list shows entries up to the app's version), so every flow that
    reaches What's new is affected. TF-084 u198: 6e8e9a617 moved 0.82.0 to 0.83.0 and the plan named nothing."""

    @staticmethod
    def _git(before, after):
        real = flows_to_check.git

        def fake(*a, **k):
            if a[:1] == ("show",) and a[1].endswith(":apps/mobile/app.json"):
                v = before if a[1].startswith("b:") else after
                return json.dumps({"expo": {"name": "MettleUp", "version": v}})
            return real(*a, **k)
        return fake

    @classmethod
    def setUpClass(cls):
        with mock.patch.object(flows_to_check, "git", cls._git("0.82.0", "0.83.0")):
            cls.rep = flows_to_check.report("b", "h", ["apps/mobile/app.json"])

    def test_a_version_bump_reaches_every_whats_new_flow(self):
        rep = self.rep
        for f in ("uat-rel-f198-dots.yaml", "uat-rel-r336-update.yaml", "uat-rel-r401-whats-new.yaml",
                  "uat-rel-r867-real-news.yaml"):
            self.assertIn(f, rep["flows"], f)
            self.assertIn("app version", rep["flows"][f][0])
        self.assertIn("u198", rep["parts"])
        self.assertNotIn("ios-save-to-gallery.yaml", rep["flows"])  # "What's new in Photos" is the iPhone's own
        self.assertIn("apps/mobile/app.json", rep["files"])

    def test_another_app_json_change_reaches_none(self):
        with mock.patch.object(flows_to_check, "git", self._git("0.83.0", "0.83.0")):
            self.assertFalse(flows_to_check.version_changed("b", "h"))
        with mock.patch.object(flows_to_check, "git", self._git("0.82.0", "0.83.0")):
            self.assertTrue(flows_to_check.version_changed("b", "h"))
        self.assertFalse(flows_to_check.version_changed("", "h"))


def _rec(run, test="apps/mobile/qa/uat-x.yaml", ids=("a", "b"), key="k1", verdict="2 faults found, first at step T2",
         profile="owner", date="2026-12-19"):
    return {"test": test, "file_ids": list(ids), "change_key": key, "verdict": verdict, "run_id": run,
            "profile": profile, "date": date}


class Refusal(unittest.TestCase):
    def _two(self, runs, **kw):
        return [_rec(r, profile=p, **kw) for r in runs for p in ("owner", "default")]

    def test_three_fault_rounds_refuse_and_the_rest_still_run(self):
        import tryout_plan as P
        recs = self._two([1, 2, 3])
        why = P.refusal("apps/mobile/qa/uat-x.yaml", ["a", "b"], "k1", recs, "2026-12-19")
        self.assertEqual(why, "3 rounds today for this version: read the whole test against the app, change it, "
                              "then try again")
        refuse = lambda p: P.refusal(p, ["a", "b"], "k1", recs, "2026-12-19")  # noqa: E731
        out = _plan(changed=["apps/mobile/qa/uat-x.yaml", "apps/mobile/qa/uat-y.yaml"],
                    pmap={"uat-x.yaml": {"u1"}, "uat-y.yaml": {"u2"}}, refuse=refuse)
        self.assertEqual(out["android_flows"], ["apps/mobile/qa/uat-y.yaml"])
        self.assertEqual(out["refused"], [{"test": "apps/mobile/qa/uat-x.yaml", "why": why}])

    def test_two_fault_rounds_four_records_do_not(self):
        import tryout_plan as P
        self.assertIsNone(P.refusal("apps/mobile/qa/uat-x.yaml", ["a", "b"], "k1", self._two([1, 2]), "2026-12-19"))

    def test_three_clean_rounds_do_not(self):
        import tryout_plan as P
        recs = self._two([1, 2, 3], verdict="clean") + self._two([4], verdict="not tried (machine)")
        self.assertIsNone(P.refusal("apps/mobile/qa/uat-x.yaml", ["a", "b"], "k1", recs, "2026-12-19"))

    def test_another_change_key_or_day_does_not(self):
        import tryout_plan as P
        self.assertIsNone(P.refusal("apps/mobile/qa/uat-x.yaml", ["a", "b"], "k2", self._two([1, 2, 3]),
                                    "2026-12-19"))
        self.assertIsNone(P.refusal("apps/mobile/qa/uat-x.yaml", ["a", "b"], "k1", self._two([1, 2, 3]),
                                    "2026-12-20"))


class GymKey(unittest.TestCase):
    """Task 1.15 (b): an empty QA_GYM_KEY leaves out a tried flow that makes a test gym, with the exact words."""

    def test_an_empty_key_with_a_code_flow(self):
        import tryout_plan as P
        self.assertEqual(P.NO_GYM_KEY, "not tried (no test-gym key)")
        code = "appId: com.mettleup.app\n---\n- inputText: ${CODE}\n"
        plain = "appId: com.mettleup.app\n---\n- launchApp\n"
        self.assertEqual(P.gym_refusal("", [plain, code]), "not tried (no test-gym key)")  # the sub-flow holds it
        self.assertEqual(P.gym_refusal("", [code]), "not tried (no test-gym key)")
        self.assertIsNone(P.gym_refusal("key", [code]))
        self.assertIsNone(P.gym_refusal("", [plain]))
        refuse = lambda p: P.gym_refusal("", [code] if p.endswith("uat-x.yaml") else [plain])  # noqa: E731
        out = _plan(changed=["apps/mobile/qa/uat-x.yaml", "apps/mobile/qa/uat-y.yaml"],
                    pmap={"uat-x.yaml": {"u1"}, "uat-y.yaml": {"u2"}}, refuse=refuse)
        self.assertEqual(out["android_flows"], ["apps/mobile/qa/uat-y.yaml"])
        self.assertEqual(out["refused"], [{"test": "apps/mobile/qa/uat-x.yaml", "why": "not tried (no test-gym key)"}])

    def test_the_real_join_sub_flow_makes_a_gym(self):
        import tryout_plan as P
        texts = P.flow_texts("apps/mobile/qa/uat-rel-f239-a-join.yaml")
        self.assertTrue(any("${CODE}" in t for t in texts))


class LaneChanged(unittest.TestCase):
    """Task 1.15 (c): a lane file or a "tryout" line of qa-device.yml / ios.yml runs the samples."""

    LANE = [".github/workflows/qa-tryout.yml", "scripts/ci/tryout_plan.py", "scripts/ci/tryout_results.py",
            "apps/mobile/qa/tryout-samples/good.yaml", ".maestro/ios/tryout-samples/bad.yaml",
            "scripts/ci/tryout_samples/x.json", ".github/actions/install-maestro/action.yml"]

    def test_each_lane_path(self):
        import tryout_plan as P
        for p in self.LANE:
            self.assertTrue(P.lane_changed([p], ""), p)

    def test_a_tryout_line_of_qa_device_or_ios(self):
        import tryout_plan as P
        diff = ("diff --git a/.github/workflows/qa-device.yml b/.github/workflows/qa-device.yml\n"
                "@@ -10 +10 @@\n-      x: 1\n+      tryout_flows: ${{ inputs.tryout_flows }}\n")
        self.assertTrue(P.lane_changed([".github/workflows/qa-device.yml"], diff))
        other = ("diff --git a/.github/workflows/ios.yml b/.github/workflows/ios.yml\n"
                 "@@ -10 +10 @@\n-      x: 1\n+      x: 2\n")
        self.assertFalse(P.lane_changed([".github/workflows/ios.yml"], other))

    def test_app_code_only_is_false(self):
        import tryout_plan as P
        self.assertFalse(P.lane_changed(["apps/mobile/src/screens/Home.tsx", "apps/mobile/src/lib/a.ts"], ""))
        self.assertFalse(P.lane_changed(["scripts/ci/test_tryout_plan.py", "scripts/ci/land.py"], ""))

    def test_the_samples_run_in_part_uh_and_the_ios_tryout_trial(self):
        import tryout_plan as P
        out = _plan(changed=list(P.SAMPLES), pmap={"uat-h.yaml": {"uh"}},
                    pick_parts=lambda hits, pmap: sorted({p for n in hits for p in pmap.get(n, ())}))
        self.assertEqual(out["android_flows"], ["apps/mobile/qa/tryout-samples/bad.yaml",
                                                "apps/mobile/qa/tryout-samples/good.yaml"])
        self.assertEqual(out["android_parts"], ["uh"])  # an empty `only` would start a whole run
        self.assertEqual(out["ios_flows"], [".maestro/ios/tryout-samples/bad.yaml",
                                            ".maestro/ios/tryout-samples/good.yaml"])
        self.assertEqual(out["ios_trials"], ["ios-tryout"])
        out = _plan(changed=list(P.SAMPLES) + ["apps/mobile/qa/uat-x.yaml"], pmap={"uat-x.yaml": {"u9"}},
                    pick_parts=lambda hits, pmap: sorted({p for n in hits for p in pmap.get(n, ())}))
        self.assertEqual(out["android_parts"], ["u9"])  # the list is not empty: uh is not added

    def test_the_samples_join_the_round(self):
        import tryout_plan as P
        self.assertEqual(P.SAMPLES, ["apps/mobile/qa/tryout-samples/good.yaml", "apps/mobile/qa/tryout-samples/bad.yaml",
                                     ".maestro/ios/tryout-samples/good.yaml", ".maestro/ios/tryout-samples/bad.yaml"])


class CodePlan(unittest.TestCase):
    """Task 2.2 (design A2.1): the plan's `code` key, from hand-made inputs (TF-003, TF-004, TF-012, TF-020)."""

    def cp(self, changed, reaches=None, fjson=None):
        import tryout_plan as TP
        return TP.code_plan(changed, reaches or {}, fjson or {})

    def test_a_new_unit_test_runs_with_its_app_typecheck(self):
        got = self.cp(["apps/mobile/test/x.test.ts"])
        self.assertEqual(got["unit"], {"apps/mobile": ["apps/mobile/test/x.test.ts"]})
        self.assertEqual(got["typecheck"], ["apps/mobile"])
        self.assertEqual(got["unit_changed_src"], {})

    def test_a_changed_worker_test(self):
        got = self.cp(["deploy/panel/a.test.mjs"])
        self.assertEqual(got["worker"], ["deploy/panel/a.test.mjs"])
        self.assertEqual(got["unit"], {})
        self.assertEqual(got["typecheck"], [])

    def test_a_changed_source_file_reached_by_two_tests_gives_both(self):
        src = "apps/mobile/src/lib/a.ts"
        reaches = {"apps/mobile/test/one.test.ts": {src, "apps/mobile/src/b.ts"},
                   "apps/mobile/test/two.test.tsx": {src}, "apps/mobile/test/far.test.ts": {"apps/mobile/src/c.ts"}}
        got = self.cp([src], reaches)
        self.assertEqual(got["unit"], {"apps/mobile": ["apps/mobile/test/one.test.ts",
                                                       "apps/mobile/test/two.test.tsx"]})
        self.assertEqual(got["unit_changed_src"], {"apps/mobile": [src]})
        self.assertEqual(got["typecheck"], ["apps/mobile"])

    def test_a_test_only_change_gives_that_test_and_its_typecheck_only(self):
        reaches = {"apps/dashboard/test/a.test.ts": {"apps/dashboard/src/a.ts"},
                   "apps/dashboard/test/b.test.ts": {"apps/dashboard/src/a.ts"}}
        got = self.cp(["apps/dashboard/test/a.test.ts"], reaches)
        self.assertEqual(got["unit"], {"apps/dashboard": ["apps/dashboard/test/a.test.ts"]})
        self.assertEqual(got["typecheck"], ["apps/dashboard"])
        self.assertEqual((got["worker"], got["panel"], got["journeys"]), ([], [], []))

    def test_an_untouched_test_that_reaches_no_changed_file_is_absent(self):
        reaches = {"apps/mobile/test/old.test.ts": {"apps/mobile/src/old.ts"},
                   "deploy/hq/old.test.mjs": {"deploy/hq/worker.js"}}
        got = self.cp(["apps/mobile/src/new.ts"], reaches)
        self.assertEqual(got["unit"], {})
        self.assertEqual(got["worker"], [])

    def test_the_test_that_reads_every_file_runs_with_a_worker_change(self):
        """R-1222: F480 landed red because no import leads from deploy/panel/phoneVisitors.mjs to dataFlows.test.ts."""
        import tryout_plan as TP
        self.assertTrue(os.path.exists(os.path.join(os.path.dirname(os.path.dirname(HERE)), TP.READS_ALL)), "the test moved: change READS_ALL")
        got = TP.code_plan_of_repo("A\tdeploy/panel/phoneVisitors.mjs", {})
        self.assertIn(TP.READS_ALL, got["unit"]["apps/dashboard"])
        read = ["deploy/hq/wrangler.jsonc", "apps/mobile/src/a.ts", "docs/legal/data-flows.json"]
        other = ["apps/mobile/test/a.test.ts", "deploy/panel/a.test.mjs", "apps/dashboard/e2e/a.spec.mjs", "docs/x.md", "scripts/a.py"]
        self.assertEqual(TP.read_by_it(read + other), set(read))

    def test_a_worker_test_reaching_a_changed_file(self):
        reaches = {"deploy/panel/worker.test.mjs": {"deploy/panel/worker.js"},
                   "deploy/panel/sub/deep.test.mjs": {"deploy/panel/worker.js"}}
        got = self.cp(["deploy/panel/worker.js"], reaches)
        self.assertEqual(got["worker"], ["deploy/panel/worker.test.mjs"])  # the node --test globs do not go deeper

    def test_specs_and_journeys_from_the_planner_json(self):
        got = self.cp(["apps/dashboard/e2e/new.spec.mjs"],
                      fjson={"specs": ["apps/dashboard/e2e/old.spec.mjs"], "journeys": ["J-F-1-01"]})
        self.assertEqual(got["panel"], ["apps/dashboard/e2e/new.spec.mjs", "apps/dashboard/e2e/old.spec.mjs"])
        self.assertEqual(got["journeys"], ["J-F-1-01"])
        self.assertEqual(got["typecheck"], ["apps/dashboard"])

    def test_the_key_has_exactly_the_six_parts(self):
        self.assertEqual(set(self.cp([])), {"typecheck", "unit", "unit_changed_src", "worker", "panel", "journeys"})


IOS_YML = os.path.join(os.path.dirname(os.path.dirname(HERE)), ".github", "workflows", "ios.yml")


def ios_check_errors(trials):
    """ios.yml's "Trial names (R-874)" rules on a trial list: a run-alone name must be the only name; ios-r783-cards
    needs ios-gate-qr; ios-r862-help with ios-gate-qr needs ios-share-r858."""
    import re
    with open(IOS_YML, encoding="utf-8") as f:
        alone = set(re.findall(r'\[ "\$only" = "(ios-[\w-]+)" \]', f.read()))
    errs = [t for t in trials if t in alone and list(trials) != [t]]
    if "ios-r783-cards" in trials and "ios-gate-qr" not in trials:
        errs.append("ios-r783-cards")
    if "ios-r862-help" in trials and "ios-gate-qr" in trials and "ios-share-r858" not in trials:
        errs.append("ios-r862-help")
    return errs


class IosTrialRules(unittest.TestCase):
    """Round 50533747745 (lab/f438-routines-first): the plan handed ios-r950 and ios-r1014 to ios.yml with 39 other
    trials, and "Trial names (R-874)" refused the list. A run-alone trial goes to its own round, named in refused."""

    def test_the_run_alone_list_matches_ios_yml(self):
        import re
        import tryout_plan as P
        with open(IOS_YML, encoding="utf-8") as f:
            self.assertEqual(set(P.RUN_ALONE), set(re.findall(r'\[ "\$only" = "(ios-[\w-]+)" \]', f.read())))

    def test_r950_with_others_passes_the_check(self):
        trial = {"ios-r950.yaml": "ios-r950", "ios-a.yaml": "ios-r1"}.get
        out = _plan(changed=[".maestro/ios/ios-r950.yaml", ".maestro/ios/ios-a.yaml"], trial_of=trial,
                    ios_affected=["ios-r1014", "ios-r2"])
        self.assertEqual(ios_check_errors(out["ios_trials"]), [])
        self.assertEqual(out["ios_trials"], ["ios-r1", "ios-r2"])
        self.assertEqual(out["ios_flows"], [".maestro/ios/ios-a.yaml"])
        why = {r["test"]: r["why"] for r in out["refused"]}
        self.assertIn("ios-r950", why)
        self.assertIn("ios-r1014", why)
        self.assertIn("runs alone", why["ios-r950"])

    def test_the_picture_trial_never_starts_by_a_round(self):
        # R-1208: it only takes pictures, so a changed flow leaves it out, also when nothing else changed.
        out = _plan(changed=["apps/mobile/qa/ios-r1208-near.yaml"], trial_of={"ios-r1208-near.yaml": "ios-r1208-near"}.get)
        self.assertEqual((out["ios_trials"], out["ios_flows"]), ([], []))
        self.assertIn("start it by its name", out["refused"][0]["why"])

    def test_a_run_alone_trial_by_itself_still_runs(self):
        out = _plan(changed=[".maestro/ios/ios-r950.yaml"], trial_of={"ios-r950.yaml": "ios-r950"}.get)
        self.assertEqual(out["ios_trials"], ["ios-r950"])
        self.assertEqual(out["refused"], [])

    def test_two_run_alone_trials_keep_the_first(self):
        out = _plan(ios_affected=["ios-r950", "ios-r1014"])
        self.assertEqual(out["ios_trials"], ["ios-r1014"])
        self.assertEqual([r["test"] for r in out["refused"]], ["ios-r950"])

    def test_the_pair_rules(self):
        out = _plan(ios_affected=["ios-r783-cards", "ios-r862-help"])
        self.assertEqual(ios_check_errors(out["ios_trials"]), [])
        self.assertEqual(out["ios_trials"], ["ios-gate-qr", "ios-r783-cards", "ios-r862-help", "ios-share-r858"])


class IosMacs(unittest.TestCase):
    """TF-334 (run 51723592944): 14 try-out flows on 2 iPhones each went to one Mac and hit its 90-minute limit."""

    def groups(self, flows, only=",ios-tryout,"):
        """The "Check groups (R-963)" step of ios.yml, run as it stands."""
        import subprocess
        import tempfile
        import yaml
        with open(IOS_YML, encoding="utf-8") as f:
            steps = yaml.safe_load(f)["jobs"]["build"]["steps"]
        run = next(s["run"] for s in steps if s.get("id") == "groups")
        body = run.split("<<'PY'\n", 1)[1].rsplit("PY", 1)[0]
        with tempfile.TemporaryDirectory() as d:
            out = os.path.join(d, "out")
            env = dict(os.environ, TRIAL="1" if only else "0", ONLY=only, TRYOUT_FLOWS=",".join(flows), GITHUB_OUTPUT=out)
            r = subprocess.run([sys.executable, "-"], input=body, cwd=os.path.dirname(os.path.dirname(os.path.dirname(IOS_YML))),
                               env=env, capture_output=True, text=True, encoding="utf-8")
            self.assertEqual(r.returncode, 0, r.stderr)
            with open(out, encoding="utf-8") as f:
                return json.loads(f.read().split("=", 1)[1]), r.stdout

    def flows(self, n):
        return [f"apps/mobile/qa/ios-sub-new-{i:02d}.yaml" for i in range(n)]

    def test_the_14_flows_of_the_red_round_go_to_two_macs(self):
        flows = self.flows(14)
        got, log = self.groups(["apps/mobile/qa/ios-first-screens.yaml"] + flows, ",ios-first-screens,ios-tryout,")
        self.assertEqual([g["group"] for g in got], ["launch", "tryout", "tryout-2"])
        parts = [g["tryout"].split() for g in got[1:]]
        self.assertEqual([len(p) for p in parts], [7, 7])
        self.assertEqual(parts[0] + parts[1], flows)  # each flow once; the flow with a trial name is not one of them
        self.assertTrue(all(g["flows"] == ",ios-tryout," for g in got[1:]))
        import phone_gate
        self.assertEqual(phone_gate.ios_groups_from_log(log), {
            "launch": ["ios-first-screens"], "tryout": ["ios-tryout"], "tryout-2": ["ios-tryout"]})

    def test_a_round_that_fits_stays_on_one_mac(self):
        import tryout_plan as P
        flows = self.flows(P.IOS_FLOWS_A_MAC)
        got, _ = self.groups(flows)
        self.assertEqual([(g["group"], g["tryout"].split()) for g in got], [("tryout", flows)])

    # The list of the night of 0.89.0 (run 52557974669): these 11 trials ran on one Mac for 5 hours.
    LONG_NIGHT = ("ios-r917 ios-r942 ios-r951 ios-r998 ios-r866 ios-r1023 ios-r1131 ios-r1140 ios-r1142 ios-f580 "
                  "ios-r1136-gym-change").split()

    def test_the_long_join_list_of_0_89_0_goes_to_three_macs(self):
        import phone_gate
        import tryout_plan as P
        got, log = self.groups([], ",".join(["ios-first-screens", "ios-gate-qr", "ios-r783-cards", *self.LONG_NIGHT]))
        self.assertEqual([g["group"] for g in got], ["launch", "gym", "join", "join-2", "join-3"])
        self.assertEqual(got[1]["flows"], ",ios-gate-qr,ios-r783-cards,")  # these two lean on each other
        parts = [g["flows"].strip(",").split(",") for g in got[2:]]
        self.assertEqual(sorted(n for p in parts for n in p), sorted(self.LONG_NIGHT))  # each name once
        for p in parts:
            self.assertLess(sum(P.IOS_MINUTES[n] for n in p), 110, p)
        self.assertEqual({g: ns for g, ns in phone_gate.ios_groups_from_log(log).items() if g.startswith("join")},
                         {g["group"]: p for g, p in zip(got[2:], parts)})  # the release check reads the same groups

    def test_a_short_join_list_and_a_single_trial_stay_on_one_mac(self):
        for only in ("ios-f444", "ios-r942,ios-r951,ios-r998"):
            got, _ = self.groups([], only)
            self.assertEqual([(g["group"], g["flows"]) for g in got], [("join", f",{only},")])

    def test_no_other_group_is_split(self):
        import tryout_plan as P
        names = [f"ios-x{i}" for i in range(20)]
        self.assertEqual(P.ios_group_parts("gym", names), [names])
        self.assertEqual(P.ios_group_parts("launch", []), [[]])
        self.assertEqual(len(P.ios_group_parts("join", names)), 5)  # a name with no minutes counts 25

    def test_every_name_with_minutes_is_a_trial_of_the_join_group(self):
        import tryout_plan as P
        with open(IOS_YML, encoding="utf-8") as f:
            line = next(ln for ln in f if ln.lstrip().startswith('("join", ['))
        self.assertEqual(set(P.IOS_MINUTES) - set(re.findall(r"ios-[\w-]+", line)), set())

    def test_a_whole_run_has_no_try_out_mac(self):
        got, _ = self.groups([], "")
        self.assertEqual([g["group"] for g in got], ["launch", "workout", "gym", "plus", "join"])
        self.assertFalse(any("tryout" in g for g in got))

    def test_the_parts_lose_no_flow_and_hold_no_more_than_the_limit(self):
        import tryout_plan as P
        for n in range(0, 60):
            flows = self.flows(n)
            parts = P.ios_mac_parts(flows + flows[:2], lambda name: None)
            self.assertEqual([f for p in parts for f in p], flows)
            self.assertTrue(all(0 < len(p) <= P.IOS_FLOWS_A_MAC for p in parts), n)

    def test_each_mac_runs_only_its_own_part(self):
        import yaml
        with open(IOS_YML, encoding="utf-8") as f:
            job = yaml.safe_load(f)["jobs"]["flows"]
        self.assertEqual(job["env"]["TRYOUT_MINE"], "${{ matrix.tryout }}")
        run = next(s["run"] for s in job["steps"] if s.get("id") == "tryout_run")
        self.assertIn('mine="${TRYOUT_MINE:-}"', run)
        self.assertNotIn('environ.get("TRYOUT_FLOWS"', run)


if __name__ == "__main__":
    unittest.main()
