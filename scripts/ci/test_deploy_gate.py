#!/usr/bin/env python3
"""R-931: the Worker deploy gate (deploy_gate.py). Pure parts only; seconds.

Run: python -m unittest discover -s scripts/ci -p 'test_deploy_gate.py'
"""
import datetime
import os
import re
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import deploy_gate as G  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


class DeployGate(unittest.TestCase):
    def test_clean_tree_on_main_passes(self):
        self.assertEqual(G.tree_problems("", True, "abc"), [])

    def test_uncommitted_edits_or_unpushed_commit_fail(self):
        self.assertTrue(G.tree_problems(" M apps/dashboard/src/x.tsx", True, "abc"))
        self.assertTrue(G.tree_problems("", False, "abc"))

    def test_tag_name_is_what_card_check_reads_as_the_last_deploy(self):
        t = G.tag_name("panel", datetime.datetime(2026, 12, 6, 12, 15, 0, tzinfo=datetime.timezone.utc))
        self.assertEqual(t, "deploy-panel-20261206T121500Z")
        self.assertTrue(re.fullmatch(r"deploy-panel-\d{8}T\d{4,6}Z?", t))

    def test_every_worker_runs_the_gate_before_its_deploy(self):
        """wrangler deploy runs build.command first and stops when it fails: no Worker may lose it."""
        for name in G.NAMES:
            with open(os.path.join(ROOT, "deploy", name, "wrangler.jsonc"), encoding="utf-8") as f:
                raw = f.read()
            self.assertRegex(raw, r'"build":\s*\{\s*"command":\s*"python \.\./\.\./scripts/ci/deploy_gate\.py '
                             + name + '"', name)
        workers = {d for d in os.listdir(os.path.join(ROOT, "deploy"))
                   if os.path.isfile(os.path.join(ROOT, "deploy", d, "wrangler.jsonc"))}
        self.assertEqual(workers, set(G.NAMES), "a new Worker needs its name in deploy_gate.NAMES and the build line")


if __name__ == "__main__":
    unittest.main()
