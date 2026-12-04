#!/usr/bin/env python3
"""Self-tests for scripts/ci/e2e_lint.py (R-887: T-06, T-08). No browser, made-up file texts.

Run: python3 -m unittest discover -s scripts/ci -p 'test_e2e_lint.py'   (ci.yml runs it)
"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(__file__))
import e2e_lint as el  # noqa: E402


class Clock(unittest.TestCase):
    def test_only_support_moves_the_clock(self):
        self.assertEqual(el.clock_problems("support.mjs", "await page.clock.fastForward(ms);"), [])
        self.assertEqual(len(el.clock_problems("a.spec.mjs", "  await page.clock.runFor(15_000);")), 1)
        self.assertEqual(len(el.clock_problems("a.spec.mjs", "await d.clock.install({ time: NOW });")), 1)
        self.assertEqual(el.clock_problems("a.spec.mjs", "// the page's clock.fastForward( is in support"), [])
        self.assertEqual(el.clock_problems("a.spec.mjs", "await wait(page, 61_000); // the page's clock"), [])


class Scroll(unittest.TestCase):
    def test_counts(self):
        text = "\n".join([
            "await expect(card).toBeVisible();",
            "await expect(bar).toBeVisible(); // in-view",
            "// await expect(x).toBeVisible();",
            "await expect(a).toBeInViewport(); await expect(b).toBeVisible({ timeout: 5000 });",
            "await see(card);",
        ])
        self.assertEqual(el.bare_count(text), 3)

    def test_may_only_go_down(self):
        self.assertEqual(el.scroll_problems({"a.spec.mjs": 3}, {"a.spec.mjs": 3}), [])
        self.assertEqual(el.scroll_problems({"a.spec.mjs": 2}, {"a.spec.mjs": 3}), [])
        self.assertEqual(len(el.scroll_problems({"a.spec.mjs": 4}, {"a.spec.mjs": 3})), 1)
        self.assertEqual(len(el.scroll_problems({"new.spec.mjs": 1}, {})), 1)

    def test_the_real_tree_passes(self):
        if not os.path.exists(el.BASELINE):
            self.skipTest("no checkout of apps/dashboard/e2e here")
        self.assertEqual(el.main([]), 0)


if __name__ == "__main__":
    unittest.main()
