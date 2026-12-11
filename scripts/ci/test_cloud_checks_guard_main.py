"""R-994: the lock for the faults only the cloud can see (test-typecheck TF-004; doc-list-missing-row TF-019, TF-039,
TF-058) is the landing gate, and this pins every link of it.

Why not on the laptop: the owner's rule (no heavy work on this laptop: type checks and test suites run in the cloud),
and most checkouts here have no test runner installed. Instead main can only move to a commit whose cloud check job
passed, and that job always runs the typecheck and the unit tests (which hold the data-flow and backup-coverage list
tests) for any change those checks read. Each link below broke once, or could:
  1. the four heavy steps exist in ci.yml's check job, run whenever the change is not paperwork, never soft-fail;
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
HEAVY_STEPS = ("Typecheck (mobile)", "Typecheck (dashboard/CRM)", "Unit tests (mobile)", "Unit tests (dashboard/CRM)")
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
        steps = {s.get("name"): s for s in self.ci["jobs"]["check"]["steps"]}
        heavy = self.ci["jobs"]["check"]["env"]["HEAVY"]
        self.assertIn("needs.scope.outputs.level != 'light'", heavy)
        for name in HEAVY_STEPS:
            self.assertIn(name, steps, f"ci.yml lost the step {name!r}")
            s = steps[name]
            self.assertNotIn("continue-on-error", s, f"{name} may never soft-fail")
            self.assertIn("env.HEAVY == 'true'", s.get("if", ""))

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


if __name__ == "__main__":
    unittest.main()
