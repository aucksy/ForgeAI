"""R-994: the lock for the faults only the cloud can see (test-typecheck TF-004; doc-list-missing-row TF-019, TF-039,
TF-058) is the landing gate, and this pins every link of it.

Why not on the laptop: the owner's rule (no heavy work on this laptop: type checks and test suites run in the cloud),
and most checkouts here have no test runner installed. Instead main can only move to a commit whose cloud check job
passed, and that job always runs the typecheck and the unit tests (which hold the data-flow and backup-coverage list
tests) for any change those checks read. Each link below broke once, or could:
  1. the heavy steps exist in ci.yml's heavy jobs (mobile, mobile-zones, panel, journeys; F406 part 3 split them out
     of `check`), which run whenever the change is not paperwork and never soft-fail;
  2. every path those checks read counts as code, never as paperwork (so the scope stays full);
  3. a code path can never go straight to main (the pre-push hook's land.py direct-check reads is_paper);
  4. the landing robot lands only a passed run (a paperwork-only drift lands only on a green main).
"""
import os
import sys
import unittest

import yaml

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import ci_scope  # noqa: E402
import land  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
HEAVY_JOBS = {  # F406 part 3 (R-1068): the job each heavy step runs in, at the same time as the others
    "mobile": ("Typecheck (mobile)", "Unit tests (mobile)"),
    "mobile-zones": ("Unit tests (mobile, TZ=Asia/Kolkata)", "Unit tests (mobile, TZ=America/New_York)"),
    "panel": ("Typecheck (dashboard/CRM)", "Unit tests (dashboard/CRM)", "Build (dashboard/CRM)"),
    "journeys": ("Admin journeys (phone, real forms)",),
}
HEAVY_IF = ("needs.scope.outputs.level != 'light' || (needs.inherit.result == 'success' && "
            "needs.inherit.outputs.ok != 'true')")
# Every step the one `check` job had on 16 Dec 2026 (before faster-check split it). Each must still run in some job.
OLD_CHECK_STEPS = (
    "Checkout", "Push range (R-929)", "Phone-test files check (flow syntax)", "Phone-test scroll lint", "Phone-test fault lint",
    "Every phone flow is in the whole run (R-932)", "Phone-test words still in the app (TF-031)",
    "Phone-test alarm-wait lint", "Phone-test tap lint (R-874)", "Phone flows to check",
    "Flows and journeys that check what you changed (R-895)", "Silent-catch ratchet", "Busy-reset ratchet",
    "Busy-reset ratchet tests", "Test gyms use names and numbers the clean-up knows", "System map gap list tests",
    "No Gaps card check", "Release-speed scripts and the release-ready count (R-898)", "Build-check scope guard (R-887)",
    "Browser test lint (R-887)", "Apple basics scripts", "Release notes scripts", "iPhone parity gate",
    "Stale-test guards (R-1050)", "Set up Node", "Help library covers every screen", "Install JS dependencies",
    "Exercise pictures (RepDB, fetched at build time)", "Promise ratchet", "Expo doctor (mobile, warn only)",
    "Typecheck (mobile)", "Unit tests (mobile)", "Unit tests (mobile, TZ=Asia/Kolkata)",
    "Unit tests (mobile, TZ=America/New_York)", "Typecheck (dashboard/CRM)", "Unit tests (dashboard/CRM)",
    "Panel Worker tests", "HQ Worker and page tests", "Build (dashboard/CRM)", "Keep the built dashboard for the deploy",
    "Panel crawl (every page, phone + computer, dark theme)", "Admin journeys (phone, real forms)",
    "Panel tests that passed on the second try", "Admin journeys - traces of a failure", "Admin journeys - UAT pictures",
    "Live claims match the store",
)
# Each test file the old R-898 step ran, and the fault log test: still run by some step of `check`.
QUICK_TESTS = ("test_release_speed.py", "test_release_cmd.py", "test_nightly.py", "test_fix_me.py", "test_phone_gate.py",
               "test_test_faults.py", "test_test_trust.py", "test_ios_flow_lint.py", "test_prepush_fast.py",
               "test_land.py", "test_store_truth.py")
# What the typecheck and the list tests read (apps/dashboard/test/legal/dataFlowsScan.ts, backupCoverage.test.ts).
READ_BY_THE_CHECKS = (
    "apps/mobile/src/backup/backupCoverage.ts", "apps/mobile/src/lib/feedback.ts", "apps/mobile/test/db/x.test.ts",
    "apps/mobile/android/app/src/main/AndroidManifest.xml", "apps/mobile/plugins/x.js", "apps/mobile/package.json",
    "apps/dashboard/src/x.tsx", "apps/dashboard/test/legal/dataFlows.test.ts", "apps/dashboard/tsconfig.json",
    "apps/hq/x.js", "deploy/panel/wrangler.jsonc", "deploy/panel/migrations/0001.sql", "deploy/hq/x.js",
    "supabase/migrations/0150_x.sql", "supabase/functions/x/index.ts", "packages/theme/x.ts", "package.json",
    "package-lock.json", "docs/legal/data-flows.json", "docs/legal/data-flows-allow.json",
    "docs/system-map/findings.jsonl",
)


class CloudChecksGuardMain(unittest.TestCase):
    def setUp(self):
        with open(os.path.join(ROOT, ".github", "workflows", "ci.yml"), encoding="utf-8") as f:
            self.ci = yaml.safe_load(f)

    def test_1_the_heavy_steps_run_on_every_code_change(self):
        jobs = self.ci["jobs"]
        for job, names in HEAVY_JOBS.items():
            self.assertIn(job, jobs, f"ci.yml lost the job {job!r}")
            self.assertIn(HEAVY_IF, jobs[job].get("if", ""), f"{job} must run whenever the change is not paperwork")
            self.assertEqual(jobs[job].get("needs"), ["scope", "inherit"], job)
            self.assertNotIn("continue-on-error", jobs[job], f"{job} may never soft-fail")
            steps = {s.get("name"): s for s in jobs[job]["steps"]}
            for name in names:
                self.assertIn(name, steps, f"ci.yml job {job} lost the step {name!r}")
                self.assertNotIn("continue-on-error", steps[name], f"{name} may never soft-fail")
        self.assertNotIn("HEAVY", jobs["check"].get("env") or {}, "the HEAVY switch is gone: heavy work is per job")

    def test_2_what_the_checks_read_is_code(self):
        for p in READ_BY_THE_CHECKS:
            self.assertEqual(ci_scope.classify([{"filename": p, "status": "modified"}])[0], "full", p)

    def test_3_none_of_it_can_go_straight_to_main(self):
        for p in READ_BY_THE_CHECKS:
            self.assertFalse(ci_scope.is_paper(p), f"{p} would pass as paperwork straight to main")

    def test_4_the_robot_lands_only_a_passed_run(self):
        for verdict in ("fail", "red", "failure", "timed_out", "cancelled", "wait", "none"):
            for inside in (True, False):
                for drift in (True, False):
                    a = land.decide(verdict, inside, drift, True, False, 99, 10 ** 6)
                    self.assertNotIn(a, ("land", "rebase_land"), (verdict, inside, drift))
        self.assertEqual(land.decide("pass", False, True, False, False, 0, 0), "rebase")  # main red: test again


class FasterCheck(unittest.TestCase):
    """F406 part 3 (faster-check, R-1068): the split of the one `check` job lost no check and kept every name."""

    def setUp(self):
        with open(os.path.join(ROOT, ".github", "workflows", "ci.yml"), encoding="utf-8") as f:
            self.text = f.read()
        self.ci = yaml.safe_load(self.text)
        self.jobs = self.ci["jobs"]

    def steps(self, job):
        return {s.get("name"): s for s in self.jobs[job].get("steps", [])}

    def test_every_old_check_step_still_runs_in_some_job(self):
        names = {s.get("name") for j in self.jobs.values() for s in j.get("steps", [])}
        for name in OLD_CHECK_STEPS:
            self.assertIn(name, names, f"the split lost the step {name!r}")

    def test_every_quick_test_file_still_runs_in_check(self):
        runs = "\n".join(s.get("run", "") for s in self.jobs["check"]["steps"])
        for f in QUICK_TESTS:
            self.assertIn(f"-p '{f}'", runs, f"{f} no longer runs in the quick checks")

    def test_check_installs_nothing_and_has_no_heavy_step(self):
        heavy = {n for names in HEAVY_JOBS.values() for n in names}
        for name, s in self.steps("check").items():
            self.assertNotIn(name, heavy)
            self.assertNotIn("npm ci", s.get("run", ""), name)

    def test_every_journey_part_runs_and_each_test_once(self):
        j = self.jobs["journeys"]
        shards = j["strategy"]["matrix"]["shard"]
        self.assertEqual(shards, list(range(1, len(shards) + 1)))
        self.assertIs(j["strategy"].get("fail-fast"), False, "one red part must not stop the others")
        run = self.steps("journeys")["Admin journeys (phone, real forms)"]["run"]
        self.assertIn("--shard=${{ matrix.shard }}/%d" % len(shards), run)
        self.assertEqual(j["name"], "journeys (${{ matrix.shard }} of %d)" % len(shards), "journeys_last.py reads the number")
        self.assertGreaterEqual(len(shards), 4, "28 Dec 2026: 3 parts took 18 to 30 of their 30 minutes")
        with open(os.path.join(ROOT, "apps", "dashboard", "playwright.config.mjs"), encoding="utf-8") as f:
            self.assertIn("fullyParallel: true", f.read(), "--shard splits by test only when fullyParallel is on")

    def test_jobs_that_test_the_panel_build_it_first(self):
        for job in ("panel", "journeys"):
            names = list(self.steps(job))
            self.assertLess(names.index("Build (dashboard/CRM)"), names.index(
                "Panel crawl (every page, phone + computer, dark theme)" if job == "panel" else
                "Admin journeys (phone, real forms)"), job)

    def test_downloads_keep_their_names(self):
        up = self.steps("panel")["Keep the built dashboard for the deploy"]["with"]
        self.assertEqual(up["name"], "dashboard-dist")  # the deploy and the inherit job take it by this name
        inherit = {s.get("name"): s for s in self.jobs["inherit"]["steps"]}
        self.assertEqual(inherit["Take its built dashboard"]["with"]["name"], "dashboard-dist")
        part = self.steps("journeys")["Admin journeys - UAT pictures"]["with"]["name"]
        self.assertEqual(part, "dashboard-uat-pictures-${{ matrix.shard }}")
        merged = self.steps("journeys")  # machine-wait: the last journeys part joins them
        m = merged["One set of UAT pictures (dashboard-uat-pictures)"]["with"]
        self.assertEqual((m["name"], m["pattern"]), ("dashboard-uat-pictures", "dashboard-uat-pictures-*"))
        tr = merged["One set of failure traces (admin-journeys-traces)"]["with"]
        self.assertEqual((tr["name"], tr["pattern"]), ("admin-journeys-traces", "admin-journeys-traces-*"))
        for w in (m, tr):  # the parts' folders start with a dot (.results): without this the merge keeps nothing
            self.assertIs(w.get("include-hidden-files"), True, w["name"])
        self.assertIs(tr.get("separate-directories"), True, "each part's results.json keeps its own folder")
        for name in ("Is this the last journeys part?", "One set of UAT pictures (dashboard-uat-pictures)",
                     "One set of failure traces (admin-journeys-traces)"):
            self.assertTrue(merged[name]["if"].startswith("${{ !cancelled()"), f"a cancelled run stops: {name}")

    def test_the_last_journeys_part_joins_the_pictures(self):
        # machine-wait (F406 change 10): the separate pictures job waited a median 5.4 min for a machine to run 30 s
        self.assertNotIn("journeys-pictures", self.jobs)
        job = self.jobs["journeys"]
        self.assertEqual(job.get("permissions"), {"actions": "read", "contents": "read"})
        order = ["Admin journeys - traces of a failure", "Admin journeys - UAT pictures",
                 "Is this the last journeys part?", "One set of UAT pictures (dashboard-uat-pictures)",
                 "One set of failure traces (admin-journeys-traces)"]
        self.assertEqual([s.get("name") for s in job["steps"] if s.get("name") in order], order)
        st = self.steps("journeys")
        last = st["Is this the last journeys part?"]
        self.assertEqual(last.get("id"), "last")
        self.assertIs(last.get("continue-on-error"), True)
        self.assertEqual(last.get("timeout-minutes"), 3)
        self.assertIn("scripts/ci/journeys_last.py", last["run"])
        self.assertIn("steps.last.outputs.last == 'true'", st[order[3]]["if"])
        self.assertIn("steps.last.outputs.traces == 'true'", st[order[4]]["if"])
        for name in order[3:]:
            self.assertIs(st[name].get("continue-on-error"), True, name)
            self.assertEqual(st[name]["uses"], "actions/upload-artifact/merge@v4", name)
        self.assertNotIn("journeys-pictures", self.jobs["tell-robot"]["needs"])
        import journeys_last as jl  # machine-wait: journeys_last.py finds the other parts' steps by these names
        self.assertEqual([jl.UPLOAD, jl.DECIDE, jl.JOIN], order[1:4])

    def test_the_deploy_takes_only_a_build_whose_panel_checks_passed(self):
        self.assertEqual(self.steps("panel")["Keep the built dashboard for the deploy"]["if"], "success()")

    def test_one_run_uses_at_most_11_machines_at_once(self):
        # GitHub Pro runs 40 jobs at once (18 Dec 2026): two whole phone runs take 18, so two build checks side by
        # side fit at 11 each.
        small = ("scope", "inherit")  # seconds long, before or after the others
        # R-1077: tell-robot needs every other job, so it starts only after all of them have ended (seconds long).
        small += ("tell-robot",)
        n = sum(len(j.get("strategy", {}).get("matrix", {}).get("shard", [1])) for k, j in self.jobs.items()
                if k not in small)
        self.assertLessEqual(n, 11, n)

    def test_only_a_land_branch_stops_its_own_older_run(self):
        c = self.ci["concurrency"]
        self.assertIs(c["cancel-in-progress"], True)
        self.assertIn("startsWith(github.ref, 'refs/heads/land/')", c["group"])
        self.assertIn("github.run_id", c["group"], "main, tags and pull requests each keep a group of their own")

    def test_fault_log_and_store_claims_are_quick_steps_the_laptop_runs(self):
        names = list(self.steps("check"))
        node = names.index("Set up Node")
        for name in ("Test-fault log rows are valid (R-928)", "Live claims match the store"):
            self.assertLess(names.index(name), node, f"{name} must sit before Set up Node (the pre-push reads those)")


if __name__ == "__main__":
    unittest.main()
