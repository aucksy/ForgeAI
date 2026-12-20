"""The try-out lane's workflow wiring (R-1099 12a A1.1, A1.3; tasks 1.2, 1.6, 1.16, 1.18).

A lab/ push starts a "Try-out" round and no build check (ci.yml ignores lab/ and try/); the round's name never looks
like a shared run's name, so no gate or fault counter mistakes it for one. Seconds, no network.
"""
import fnmatch
import os
import re
import unittest

import yaml

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
WF = os.path.join(ROOT, ".github", "workflows")


def load(name):
    with open(os.path.join(WF, name), encoding="utf-8") as f:
        return yaml.safe_load(f)


def text(name):
    with open(os.path.join(WF, name), encoding="utf-8") as f:
        return f.read()


CALLERS = ("android-app", "android-owner", "android-default", "ios", "android-whole-owner", "android-whole-default")


def on(wf):
    return wf.get("on", wf.get(True))


def branch_matches(patterns, branch):
    """GitHub's rule: patterns are read in order, a `!` pattern removes a match, the last matching pattern wins."""
    hit = False
    for p in patterns:
        neg = p.startswith("!")
        pat = p[1:] if neg else p
        if fnmatch.fnmatchcase(branch, pat.replace("**", "*")):
            hit = not neg
    return hit


class Trigger(unittest.TestCase):
    def setUp(self):
        self.wf = load("qa-tryout.yml")

    def test_run_name_is_a_try_out_name(self):
        rn = self.wf["run-name"]
        self.assertIn("Try-out ({0})", rn)
        for bad in ("Device QA (", "(partial", "iPhone trial"):
            self.assertNotIn(bad, rn)

    def test_only_a_push_starts_it(self):
        self.assertEqual(list(on(self.wf).keys()), ["push"])
        self.assertEqual(on(self.wf)["push"]["branches"], ["lab/**"])

    def test_a_newer_push_stops_the_older_round(self):
        c = self.wf["concurrency"]
        self.assertTrue(c["group"].startswith("tryout-"))
        self.assertIs(c["cancel-in-progress"], True)

    def test_report_runs_unless_cancelled(self):
        self.assertEqual(self.wf["jobs"]["report"]["if"], "${{ !cancelled() }}")

    def test_only_report_writes_among_jobs_that_call_nothing(self):
        # The calling jobs (task 1.2 b) hold `uses:` from task 1.16 on; until then they are shells, so they are named.
        writers = [j for j, body in self.wf["jobs"].items()
                   if "uses" not in body and j not in CALLERS
                   and (body.get("permissions") or {}).get("contents") == "write"]
        self.assertEqual(writers, ["report"])

    def test_every_calling_job_grants_what_the_called_jobs_ask(self):
        jobs = self.wf["jobs"]
        callers = [j for j in jobs if j in CALLERS or "uses" in jobs[j]]
        self.assertTrue(callers)
        for j in callers:
            self.assertEqual(jobs[j].get("permissions"), {"actions": "write", "contents": "write"}, j)

    def test_top_level_rights_are_read_only(self):
        self.assertEqual(self.wf["permissions"], {"contents": "read", "actions": "read"})


class BuildCheckIgnoresLab(unittest.TestCase):
    def setUp(self):
        self.push = on(load("ci.yml"))["push"]

    def test_branches_key(self):
        self.assertEqual(self.push["branches"], ["**", "!lab/**", "!try/**"])
        self.assertNotIn("branches-ignore", self.push)

    def test_shared_branches_still_match(self):
        for b in ("main", "land/x", "preview/x", "plan/c12-x"):
            self.assertTrue(branch_matches(self.push["branches"], b), b)

    def test_lab_and_try_do_not(self):
        for b in ("lab/x", "try/x", "lab/a/b"):
            self.assertFalse(branch_matches(self.push["branches"], b), b)


SUFFIX = ("${{ inputs.tryout && format('-tryout-{0}{1}', inputs.profile, inputs.only == '' && '-whole' || '') "
          "|| '' }}")


def main_text(name):
    """The workflow as it is on origin/main (the still-works baseline); None when git cannot read it."""
    import subprocess
    r = subprocess.run(["git", "show", f"origin/main:.github/workflows/{name}"], cwd=ROOT, capture_output=True,
                       text=True, encoding="utf-8", errors="replace")
    return r.stdout if r.returncode == 0 and r.stdout else None


def inner(expr):
    """`${{ X }}` -> X."""
    expr = expr.strip()
    assert expr.startswith("${{") and expr.endswith("}}"), expr
    return expr[3:-2].strip()


class DeviceQaTryoutInputs(unittest.TestCase):
    """Task 1.6 (design A1.3): qa-device.yml takes the try-out inputs; with them empty it is today's run."""

    def setUp(self):
        self.wf = load("qa-device.yml")
        self.text = text("qa-device.yml")
        self.jobs = self.wf["jobs"]

    def _steps(self, job):
        return self.jobs[job]["steps"]

    def _step(self, job, name):
        return next(s for s in self._steps(job) if s.get("name") == name)

    def test_the_seven_inputs(self):
        ins = on(self.wf)["workflow_call"]["inputs"]
        want = {"only": "string", "profile": "string", "api": "string", "tryout": "boolean",
                "tryout_flows": "string", "build_only": "boolean", "app_key": "string"}
        self.assertEqual(set(ins), set(want))
        for k, t in want.items():
            self.assertEqual(ins[k]["type"], t, k)
            self.assertIs(ins[k]["required"], False, k)
            self.assertEqual(ins[k]["default"], False if t == "boolean" else "", k)

    def test_build_only_skips_the_phones_and_the_report(self):
        for j in ("device-qa", "report"):
            self.assertIn("!inputs.build_only", self.jobs[j]["if"], j)
        # the report keeps its own condition
        self.assertIn("always() && needs.plan.result == 'success'", self.jobs["report"]["if"])

    def test_run_line_holds_the_runner_default(self):
        script = self._step("device-qa", "Run the workout QA on an emulator")["with"]["script"]
        self.assertIn('bash "${QA_RUNNER:-apps/mobile/qa/run-device-qa.sh}" "$GITHUB_WORKSPACE/qa.apk"', script)
        self.assertNotIn("bash apps/mobile/qa/run-device-qa.sh", script)

    def test_try_out_copy_step_right_before_the_run(self):
        names = [s.get("name") for s in self._steps("device-qa")]
        i = names.index("Try-out copy")
        self.assertEqual(names[i + 1], "Run the workout QA on an emulator")
        st = self._steps("device-qa")[i]
        self.assertEqual(st["if"], "${{ inputs.tryout }}")
        self.assertEqual(st["env"]["TRYOUT_FLOWS"], "${{ inputs.tryout_flows }}")
        for want in ('python3 scripts/ci/tryout_soften.py --flows "$TRYOUT_FLOWS"',
                     '--base "$(git merge-base origin/main HEAD)"', '--out "$RUNNER_TEMP/tryout"',
                     "QA_RUNNER=$RUNNER_TEMP/tryout/apps/mobile/qa/run-device-qa.sh", "QA_RETRY=0", "QA_NO_RESET=1",
                     "$GITHUB_ENV"):
            self.assertIn(want, st["run"], want)

    def test_every_upload_carries_the_try_out_suffix_and_7_days(self):
        n = 0
        for j in ("device-qa", "report"):
            for s in self._steps(j):
                if str(s.get("uses", "")).startswith("actions/upload-artifact"):
                    n += 1
                    self.assertTrue(s["with"]["name"].endswith(SUFFIX), (j, s["with"]["name"]))
                    rd = str(s["with"]["retention-days"])
                    self.assertRegex(rd, r"^\$\{\{ inputs\.tryout && 7 \|\| \d+ \}\}$", (j, rd))
        self.assertEqual(n, 3)

    def test_each_call_reports_only_its_own_results(self):
        # Open from build (12): the two profile calls (and task 1.18's whole calls) share one run.
        dl = self._step("report", "Get every shard's evidence")
        self.assertEqual(dl["with"]["pattern"], "qa-out-*" + SUFFIX)
        gather = self._step("report", "Gather it as qa-out/<shard>/")
        self.assertEqual(gather["env"]["SUFFIX"], SUFFIX)
        self.assertIn('n="${n%"$SUFFIX"}"', gather["run"])

    def test_labeller_gets_tryout_in_a_round(self):
        run = self._step("report", "Why the round failed")["run"]
        self.assertIn("${{ inputs.tryout && '--tryout' || '' }}", run)

    def test_concurrency_try_out_group_and_today_unchanged(self):
        g = inner(self.wf["concurrency"]["group"])
        head = "inputs.tryout && format('qa-tryout-{0}-{1}', github.run_id, inputs.profile) || ("
        self.assertTrue(g.startswith(head), g)
        self.assertTrue(g.endswith(")"), g)
        today = g[len(head):-1]
        base = main_text("qa-device.yml")
        if base is None:
            self.skipTest("origin/main not readable")
        main_g = inner(yaml.safe_load(base)["concurrency"]["group"])
        if main_g.startswith(head) and main_g.endswith(")"):  # main has the try-out group too (12a on main, TF-170)
            main_g = main_g[len(head):-1]
        self.assertEqual(today, main_g)

    def test_run_name_unchanged(self):
        base = main_text("qa-device.yml")
        if base is None:
            self.skipTest("origin/main not readable")
        self.assertEqual(self.wf["run-name"], yaml.safe_load(base)["run-name"])

    def test_try_out_profiles_are_owner_or_default_only(self):
        # Hard rule: no large-text profile (font 2.0); owner is font 1.3, default 1.0.
        for j, body in load("qa-tryout.yml")["jobs"].items():
            if "qa-device.yml" in str(body.get("uses", "")):
                self.assertIn(body.get("with", {}).get("profile"), ("owner", "default"), j)
        prof = on(self.wf)["workflow_dispatch"]["inputs"]["profile"]["options"]
        self.assertEqual(prof, ["default", "owner"])


class LaneJobs(unittest.TestCase):
    """Task 1.16 (a) and (b): the round's jobs and the samples' place."""

    def setUp(self):
        self.jobs = load("qa-tryout.yml")["jobs"]

    def run_text(self, job):
        return "\n".join(str(s.get("run", "")) for s in self.jobs[job].get("steps", []))

    def test_plan_job(self):
        p = self.jobs["plan"]
        co = [s for s in p["steps"] if str(s.get("uses", "")).startswith("actions/checkout")][0]
        self.assertEqual(co["with"]["fetch-depth"], 0)
        self.assertIn("python3 scripts/ci/tryout_plan.py > plan.json", self.run_text("plan"))
        for k in ("android_parts", "android_flows", "ios_trials", "ios_flows", "whole_android", "whole_files",
                  "whole_ios_sub", "lane_changed"):
            self.assertIn(k, p["outputs"], k)
        self.assertEqual(p["env"]["QA_GYM_KEY"], "${{ secrets.QA_GYM_KEY }}")

    def test_android_calls(self):
        app = self.jobs["android-app"]
        self.assertEqual(app["uses"], "./.github/workflows/qa-device.yml")
        self.assertIs(app["with"]["build_only"], True)
        self.assertEqual(app["secrets"], "inherit")
        self.assertIn("whole_android", app["if"])
        self.assertIn("android_flows", app["if"])
        for prof in ("owner", "default"):
            j = self.jobs["android-" + prof]
            self.assertEqual(j["uses"], "./.github/workflows/qa-device.yml")
            self.assertEqual(j["secrets"], "inherit")
            w = j["with"]
            self.assertEqual((w["profile"], w["api"], w["tryout"]), (prof, "34", True))
            for k in ("only", "tryout_flows", "app_key"):
                self.assertIn(k, w)
            self.assertIn("android_flows", j["if"])
            self.assertEqual(j["permissions"], {"actions": "write", "contents": "write"})

    def test_ios_call(self):
        j = self.jobs["ios"]
        self.assertEqual(j["uses"], "./.github/workflows/ios.yml")
        self.assertEqual(j["with"]["only"], "${{ needs.plan.outputs.ios_only }}")
        self.assertEqual(j["with"]["tryout_flows"], "${{ needs.plan.outputs.ios_tryout_flows }}")
        plan = self.run_text("plan")
        self.assertIn('print("ios_only=" + ",".join(p["ios_trials"]))', plan)
        self.assertIn('print("ios_tryout_flows=" + ",".join(p["ios_flows"] + p["whole_ios_sub"]))', plan)
        self.assertEqual(j["permissions"], {"actions": "write", "contents": "write"})

    def test_report_job(self):
        run = self.run_text("report")
        for cmd in ("python3 scripts/ci/tryout_mask.py", "python3 scripts/ci/tryout_report.py",
                    "python3 scripts/ci/tryout_results.py add", "$GITHUB_STEP_SUMMARY", "--lane"):
            self.assertIn(cmd, run)
        self.assertLess(run.index("tryout_mask.py"), run.index("tryout_report.py"))
        dl = [s for s in self.jobs["report"]["steps"] if str(s.get("uses", "")).startswith("actions/download-artifact")]
        self.assertTrue(dl)
        # ios.yml's merged upload is named plain "iphone-screens" (round 50413087625 found none with "iphone-screens-*").
        pats = [s["with"]["pattern"] for s in dl]
        self.assertIn("iphone-screens*", pats)
        self.assertNotIn("iphone-screens-*", pats)

    def test_no_whole_run_glob_lists_a_sample(self):
        import sys
        sys.path.insert(0, HERE)
        import whole_run_flows as W
        listed = W.all_flows() + list(W.whole_run_flows()) if hasattr(W, "whole_run_flows") else W.all_flows()
        self.assertFalse([n for n in listed if "tryout-samples" in n or n in ("good.yaml", "bad.yaml")])
        with open(os.path.join(HERE, "qa_shards.py"), encoding="utf-8") as f:
            self.assertNotIn("tryout-samples", f.read())


class Stage2(unittest.TestCase):
    """Task 1.18 (a): stage 1's verdict, then the whole Android run in try-out mode on owner and default."""

    def setUp(self):
        self.jobs = load("qa-tryout.yml")["jobs"]

    def test_stage1(self):
        s = self.jobs["stage1"]
        self.assertEqual(s["needs"], ["plan", "android-owner", "android-default"])
        self.assertEqual(s["if"], "${{ !cancelled() && needs.plan.outputs.whole_android == 'true' }}")
        self.assertEqual(s["runs-on"], "ubuntu-latest")
        self.assertEqual(s["outputs"], {"clean": "${{ steps.v.outputs.clean }}"})
        pats = [st["with"]["pattern"] for st in s["steps"]
                if str(st.get("uses", "")).startswith("actions/download-artifact@v4")]
        self.assertEqual(pats, ["*-tryout-owner", "*-tryout-default"])
        v = [st for st in s["steps"] if st.get("id") == "v"][0]["run"]
        self.assertIn("python3 scripts/ci/tryout_report.py --verdict-only qa-stage1 >> \"$GITHUB_OUTPUT\"", v)
        self.assertIn("echo clean=true >> \"$GITHUB_OUTPUT\"", v)
        self.assertIn("needs.plan.outputs.android_flows }}' = '[]'", v)

    def test_whole_calls(self):
        for prof in ("owner", "default"):
            j = self.jobs["android-whole-" + prof]
            self.assertEqual(j["needs"], ["plan", "android-app", "stage1"])
            self.assertEqual(j["if"], "${{ !cancelled() && needs.stage1.outputs.clean == 'true' && "
                                      "needs.android-app.result == 'success' }}")
            self.assertEqual(j["uses"], "./.github/workflows/qa-device.yml")
            self.assertEqual(j["secrets"], "inherit")
            w = j["with"]
            self.assertEqual((w["only"], w["profile"], w["api"], w["tryout"]), ("", prof, "34", True))
            self.assertEqual(w["tryout_flows"], "${{ needs.plan.outputs.android_tryout_flows }}")
            self.assertEqual(w["app_key"], self.jobs["android-owner"]["with"]["app_key"])
            self.assertEqual(j["permissions"], {"actions": "write", "contents": "write"})

    def test_report_needs_the_three(self):
        for k in ("stage1", "android-whole-owner", "android-whole-default"):
            self.assertIn(k, self.jobs["report"]["needs"])
        run = "\n".join(str(s.get("run", "")) for s in self.jobs["report"]["steps"])
        self.assertIn("--whole", run)


class CodeJobs(unittest.TestCase):
    """Task 2.8 (design A2.1, A2.6): the code tests and the journeys a change touches, soft, in the same round."""

    def setUp(self):
        self.wf = load("qa-tryout.yml")
        self.jobs = self.wf["jobs"]
        self.code = self.jobs["code"]
        self.run = "\n".join(str(s.get("run", "")) for s in self.code["steps"])

    def test_the_plan_hands_on_the_code_key(self):
        outs = self.jobs["plan"]["outputs"]
        for k in ("code", "code_any", "journeys_only"):
            self.assertEqual(outs[k], "${{ steps.plan.outputs.%s }}" % k)
        plan_run = "\n".join(str(s.get("run", "")) for s in self.jobs["plan"]["steps"])
        self.assertIn('print("journeys_only=" + ",".join(p["code"].get("journeys") or []))', plan_run)

    def test_code_runs_on_a_code_change_or_a_lane_change(self):
        self.assertEqual(self.code["needs"], "plan")
        self.assertEqual(self.code["if"], "${{ needs.plan.outputs.code_any == 'true' || "
                                          "needs.plan.outputs.lane_changed == 'true' }}")
        co = [s for s in self.code["steps"] if str(s.get("uses", "")).startswith("actions/checkout")][0]
        self.assertEqual(co["with"]["fetch-depth"], 0)

    def test_the_same_setup_as_the_build_check(self):
        names = [s.get("name") for s in self.code["steps"]]
        for n in ("Set up Node", "Install JS dependencies", "Exercise pictures (RepDB, fetched at build time)"):
            self.assertIn(n, names)
        node = [s for s in self.code["steps"] if s.get("name") == "Set up Node"][0]
        self.assertEqual(node["with"]["node-version"], 22)

    def test_every_test_kind_and_every_time_zone(self):
        for cmd in ("npm run typecheck", "npx vitest related --run", "--reporter=json", "--retry=0",
                    "TZ=Asia/Kolkata", "TZ=America/New_York", "vitest-notz.json", "vitest-Asia_Kolkata.json",
                    "vitest-America_New_York.json", "node --test", "--test-reporter=junit",
                    "--test-reporter-destination=", "npm run " + "build", "python3 scripts/ci/tryout_soft_specs.py",
                    "npx playwright test", "--retries=0", "not-tried.txt"):
            self.assertIn(cmd, self.run, cmd)
        self.assertLess(self.run.index("tryout_soft_specs.py"), self.run.index("npx playwright test"))

    def test_nothing_stops_the_job_early(self):
        for line in self.run.splitlines():
            ln = line.strip()
            if ln.startswith(("npx ", "npm run", "node --test", "TZ=")):
                self.assertTrue(ln.endswith("|| true"), ln)

    def test_the_lane_samples(self):
        for cmd in ("--root ../../scripts/ci/tryout_samples",
                    '--config "$GITHUB_WORKSPACE/scripts/ci/tryout_samples/vitest.samples.config.ts"',
                    "../../scripts/ci/tryout_samples/panel/playwright.samples.config.mjs"):
            self.assertIn(cmd, self.run)
        # Round 50557563678 (task 2.8 e): vitest reads --config from --root, so the relative form named
        # scripts/scripts/ci/... and the unit samples gave no verdict. The config path is absolute.
        self.assertNotIn("--config ../../scripts/ci/tryout_samples/vitest.samples.config.ts", self.run)
        self.assertIn('[ "$LANE_CHANGED" = true ]', self.run)

    def test_outputs_kept_seven_days(self):
        up = [s for s in self.code["steps"] if str(s.get("uses", "")).startswith("actions/upload-artifact")][0]
        self.assertEqual(up["with"]["name"], "tryout-code")
        self.assertEqual(up["with"]["retention-days"], 7)
        self.assertEqual(up.get("if"), "always()")

    def test_journeys_soft_through_the_shared_workflow(self):
        j = self.jobs["journeys"]
        self.assertEqual(j["needs"], "plan")
        self.assertEqual(j["if"], "${{ needs.plan.outputs.journeys_only != '' }}")
        self.assertEqual(j["uses"], "./.github/workflows/qa-journeys.yml")
        self.assertEqual(j["with"], {"only": "${{ needs.plan.outputs.journeys_only }}", "soft": True})
        self.assertEqual(j["secrets"], "inherit")

    def test_the_report_reads_the_code_part(self):
        r = self.jobs["report"]
        self.assertIn("code", r["needs"])
        self.assertIn("journeys", r["needs"])
        pats = [s["with"].get("pattern") or s["with"].get("name") for s in r["steps"]
                if str(s.get("uses", "")).startswith("actions/download-artifact")]
        self.assertIn("tryout-code", pats)
        self.assertIn("qa-journeys", pats)
        run = "\n".join(str(s.get("run", "")) for s in r["steps"])
        self.assertIn("--code code", run)


class RecordFaultyVersions(unittest.TestCase):
    """Task 4.4 (e): the step that keeps faulty versions never turns a shared run red (review find 5)."""

    def step(self, name):
        wf = load(name)
        for job in wf["jobs"].values():
            for st in job.get("steps") or []:
                if st.get("name") == "Record faulty versions":
                    return job, st
        self.fail(f"{name} has no step 'Record faulty versions'")

    def check(self, name, tryout_if):
        job, st = self.step(name)
        self.assertIs(st.get("continue-on-error"), True, name)
        run = st["run"]
        for part in ("--unshallow", "refs/heads/main:refs/remotes/origin/main", "::warning::",
                     "scripts/ci/faulty_versions.py record", "tryout_results.py latest --phone"):
            self.assertIn(part, run, name)
        self.assertIn(tryout_if, str(st.get("if")), name)
        self.assertEqual((job.get("permissions") or {}).get("contents"), "write", name)

    def test_qa_device(self):
        self.check("qa-device.yml", "inputs.tryout != true")

    def test_ios(self):
        self.check("ios.yml", "inputs.tryout_flows == ''")


class NewFlowsNoRetry(unittest.TestCase):
    """Task 4.10 (A4.6): the phone runs know their new or changed tests and never try them twice by themselves."""

    def test_the_android_plan_hands_on_the_new_parts(self):
        wf = load("qa-device.yml")
        plan = wf["jobs"]["plan"]
        self.assertEqual(plan["outputs"]["new_parts"], "${{ steps.newparts.outputs.list }}")
        step = [s for s in plan["steps"] if s.get("id") == "newparts"]
        self.assertEqual(len(step), 1)
        self.assertIn("git fetch --no-tags origin main", step[0]["run"])
        self.assertIn('echo "list=$(python3 scripts/ci/new_flows.py --android)" >> "$GITHUB_OUTPUT"', step[0]["run"])

    def test_each_shard_gets_and_prints_the_new_parts(self):
        job = load("qa-device.yml")["jobs"]["device-qa"]
        self.assertEqual(job["env"]["QA_NEW_PARTS"], "${{ needs.plan.outputs.new_parts }}")
        first = [s for s in job["steps"] if "run" in s][0]
        self.assertIn('echo "QA_NEW_PARTS: $QA_NEW_PARTS"', first["run"])

    def test_the_runner_holds_the_case_line_once(self):
        with open(os.path.join(ROOT, "apps", "mobile", "qa", "run-device-qa.sh"), encoding="utf-8") as f:
            sh = f.read()
        line = ('case " ${QA_NEW_PARTS:-} " in *" $n "*) log "NO RETRY $up: new or changed flow"; UPART=""; '
                'UPART_REDS="$UPART_REDS $n"; status=$prev; return 1 ;; esac')
        self.assertEqual(sh.count(line), 1)
        i = sh.index(line)
        self.assertTrue(sh[i:].split("\n", 1)[1].lstrip().startswith(
            'if [ "$UPART_APPBUG" = 1 ] || [ "${QA_RETRY:-1}" = 0 ]; then'))

    def test_the_iphone_wrapper_holds_the_new_flows(self):
        wf = load("ios.yml")
        steps = wf["jobs"]["flows"]["steps"]
        names = [s.get("name") for s in steps]
        i = names.index("New or changed flows")
        self.assertEqual(steps[i - 1].get("id"), "checkout")
        run = steps[i]["run"]
        self.assertIn("git fetch --no-tags --unshallow origin || git fetch --no-tags origin main", run)
        self.assertIn('echo "IOS_NEW_FLOWS=$(python3 scripts/ci/new_flows.py --ios)" >> "$GITHUB_ENV"', run)
        self.assertIn('echo "IOS_NEW_FLOWS: $(python3 scripts/ci/new_flows.py --ios)"', run)
        t = text("ios.yml")
        line = 'case " ${IOS_NEW_FLOWS:-} " in *" $name "*) echo "NO RETRY $name: new or changed flow"; protected=1 ;; esac'
        self.assertEqual(t.count(line), 1)
        before = t[:t.index(line)].rstrip().splitlines()[-1].strip()
        self.assertEqual(before, "set +f")


if __name__ == "__main__":
    unittest.main()
