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

    def test_still_works_the_deploy_check(self):
        """R-1196: the mail Worker has the check too; an unknown name is refused before anything is asked of git."""
        self.assertEqual(G.NAMES, ("panel", "hq", "gate", "mail", "clips"))
        import contextlib
        import io
        for argv in (["deploy_gate.py", "post"], ["deploy_gate.py"]):
            said = io.StringIO()
            with contextlib.redirect_stdout(said):
                self.assertEqual(G.main(argv), 2)
            self.assertIn("panel|hq|gate|mail|clips", said.getvalue())

    def test_every_worker_runs_the_gate_before_its_deploy(self):
        """wrangler deploy runs build.command first and stops when it fails: no Worker may lose it."""
        for name in G.NAMES:
            with open(os.path.join(ROOT, "deploy", name, "wrangler.jsonc"), encoding="utf-8") as f:
                raw = f.read()
            self.assertRegex(raw, r'"build":\s*\{\s*"command":\s*"(?:python \.\./\.\./scripts/clips_site\.py verify && )?python \.\./\.\./scripts/ci/deploy_gate\.py '
                             + name + '"', name)
        workers = {d for d in os.listdir(os.path.join(ROOT, "deploy"))
                   if os.path.isfile(os.path.join(ROOT, "deploy", d, "wrangler.jsonc"))}
        self.assertEqual(workers, set(G.NAMES), "a new Worker needs its name in deploy_gate.NAMES and the build line")


class PanelFixList(unittest.TestCase):
    """R-1075 (fixlist-per-kind): a panel deploy reads only the admin panel part of origin/main's fix list.
    Each test builds its own list text: no test reads the live docs/qa/fix-me.json."""

    TODAY = "2026-12-20"

    def list_text(self, *rows):
        import json
        import fix_me
        d = fix_me.blank()
        for kind, first in rows:
            d["entries"].append({"kind": kind, "flow": f"{kind}-test", "part": "p", "first_seen": first,
                                 "last_seen": first, "runs": [1], "green_dates": [], "last_flaky_at": first + "T00:00:00Z"})
        return json.dumps(d)

    def test_only_an_old_panel_entry_stops_the_panel_deploy(self):
        shown, blocks = G.fixme_problems(self.list_text(("panel", "2026-12-01")), self.TODAY)
        self.assertEqual(len(blocks), 1)
        self.assertIn("admin panel panel-test", blocks[0])
        self.assertTrue(any("panel-test" in s for s in shown), shown)
        import fix_me
        self.assertEqual(shown[-1], fix_me.FIX_STEPS, "critic A2: the stop says the way out")
        self.assertFalse(any(s.startswith("BLOCKS:") for s in shown), "each block is printed once, as a FAIL line")

    def test_a_new_panel_entry_shows_but_does_not_stop_the_deploy(self):
        shown, blocks = G.fixme_problems(self.list_text(("panel", "2026-12-18")), self.TODAY)
        self.assertEqual(blocks, [])
        self.assertTrue(any("panel-test" in s for s in shown), shown)

    def test_old_phone_and_iphone_entries_never_stop_a_panel_deploy(self):
        shown, blocks = G.fixme_problems(self.list_text(("android", "2026-11-01"), ("iphone", "2026-11-01")), self.TODAY)
        self.assertEqual(blocks, [])
        self.assertFalse(any("android-test" in s or "iphone-test" in s for s in shown), shown)

    def test_a_list_it_cannot_read_stops_the_deploy(self):
        for bad in ("", "{not json", "[]"):
            shown, blocks = G.fixme_problems(bad, self.TODAY)
            self.assertEqual(len(blocks), 1, bad)
            self.assertIn("could not read docs/qa/fix-me.json on origin/main", blocks[0])

    def test_only_the_panel_deploy_reads_the_fix_list_from_origin_main(self):
        with open(os.path.join(ROOT, "scripts", "ci", "deploy_gate.py"), encoding="utf-8") as f:
            src = f.read()
        self.assertIn('    if name == "panel":  # R-1075', src)
        self.assertIn('git("show", "origin/main:docs/qa/fix-me.json")', src)
        self.assertEqual(src.count("fix-me.json\")"), 1, "one read only, inside the panel branch")


if __name__ == "__main__":
    unittest.main()
