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

    def test_no_own_timer_under_the_test_clock(self):
        # small-desk-repairs.spec.mjs as it was on 4e244469d (TF-596): the look of every minute never came
        self.assertEqual(len(el.clock_problems("a.spec.mjs", "    window.setInterval = (fn, ms) => real(fn, ms / 60);")), 1)
        self.assertEqual(el.clock_problems("a.spec.mjs", "    if (window.setTimeout === real) return;"), [])
        self.assertEqual(el.clock_problems("a.spec.mjs", "  await runClock(page, 61_000);"), [])

    def test_no_day_by_its_place_on_the_real_day(self):
        # e2e/demo.spec.mjs as it was until 26 Dec 2026 (TF-465): red on a Saturday night and on a Sunday
        pick = "  await book.getByLabel('Day').selectOption({ index: 1 });\n"
        self.assertEqual(len(el.clock_problems("a.spec.mjs", pick)), 1)
        self.assertEqual(el.clock_problems("a.spec.mjs", "  await fixClock(page, NOW);\n" + pick), [])
        self.assertEqual(el.clock_problems("a.spec.mjs", "  await main.getByRole('button', { name: 'Next week' }).tap();\n" + pick), [])


class RequestClose(unittest.TestCase):
    def test_the_old_mistake_fails(self):
        # e2e/r1124-see-request.spec.mjs as it was on 3cc428d3b (CI run 50982783377)
        old = "\n".join(["  test('R-1124', async ({ page }) => {",
                         "    const form = sheet(page, 'Membership request');",
                         "    await form.getByTestId('member-form-close').tap();"])
        self.assertEqual(len(el.request_close_problems("a.spec.mjs", old)), 1)
        self.assertEqual(len(el.request_close_problems(
            "a.spec.mjs", "await sheet(page, 'Membership request').getByTestId('member-form-close').click();")), 1)

    def test_close_and_the_add_member_form_pass(self):
        ok = "\n".join(["  test('a', async ({ page }) => {",
                        "    const form = sheet(page, 'Membership request');",
                        "    await form.getByRole('button', { name: 'Close' }).tap();",
                        "  test('b', async ({ page }) => {",
                        "    const form = sheet(page, 'Add member');",
                        "    await form.getByTestId('member-form-close').tap();"])
        self.assertEqual(el.request_close_problems("a.spec.mjs", ok), [])


class TopBar(unittest.TestCase):
    def test_the_old_mistake_fails(self):
        # e2e/small-desk-repairs.spec.mjs as it was on ecea060d1 (try-out run 52637934685)
        old = "    const colours = page.locator('[data-top-bar]').getByRole('radiogroup', { name: 'Screen colours' });"
        self.assertEqual(len(el.top_bar_problems("a.spec.mjs", old)), 1)

    def test_the_door_and_a_computer_pass(self):
        self.assertEqual(el.top_bar_problems("a.spec.mjs", "  await pickInTopBar(page, 'Dark');"), [])
        self.assertEqual(el.top_bar_problems("a.spec.mjs", "  page.locator('[data-top-bar]').getByRole('radio'); // computer"), [])
        self.assertEqual(el.top_bar_problems("a.spec.mjs", "  await see(page.locator('[data-top-bar]'));"), [])


class LogoLink(unittest.TestCase):
    def test_the_old_mistake_fails(self):
        # e2e/f470-receipt.spec.mjs as it was on 651761cd4 (try-out run 50986095466)
        self.assertEqual(len(el.logo_link_problems("a.spec.mjs", "const LOGO = 'https://logo.example/shakti.png';")), 1)
        self.assertEqual(len(el.logo_link_problems("a.spec.mjs", "  brand = { logoUrl: 'https://x.co/a.png' };")), 1)

    def test_our_own_picture_store_passes(self):
        ok = "const LOGO = `https://h.supabase.co/storage/v1/object/public/gym-logos/${'a1b2c3d4'.repeat(6)}/shakti.png`;"
        self.assertEqual(el.logo_link_problems("a.spec.mjs", ok), [])
        self.assertEqual(el.logo_link_problems("a.spec.mjs", "// const LOGO = 'https://logo.example/shakti.png';"), [])


class Reconnect(unittest.TestCase):
    OLD = "\n".join([  # the R-978 drop test as it was on 9afb578cf (CI run 48820166748)
        "test('the internet drops at Confirm', async ({ page }) => {",
        "  server.disconnect();",
        "  await save.tap();",
        "  server.reconnect();",
        "  if (await add.isVisible()) {",
        "    await expect(save).toBeEnabled({ timeout: 20_000 });",
        "    await save.tap();",
        "  }",
        "});",
    ])

    def test_the_old_r978_wait_is_found(self):
        self.assertEqual(len(el.reconnect_problems("r978-uat.spec.mjs", self.OLD)), 1)

    def test_end_state_and_marked_lines_pass(self):
        fixed = self.OLD.replace("    await expect(save).toBeEnabled({ timeout: 20_000 });",
                                 "    await expect(add).toBeHidden({ timeout: 15_000 });")
        self.assertEqual(el.reconnect_problems("a.spec.mjs", fixed), [])
        marked = self.OLD.replace("20_000 });", "20_000 }); // still-open")
        self.assertEqual(el.reconnect_problems("a.spec.mjs", marked), [])
        before = "\n".join(["test('x', async () => {", "  await expect(b).toBeEnabled();", "  server.reconnect();",
                             "});", "test('y', async () => {", "  await expect(b).toBeEnabled();", "});"])
        self.assertEqual(el.reconnect_problems("a.spec.mjs", before), [])


class PinServer(unittest.TestCase):
    def test_the_pin_question_needs_the_pin_part(self):
        ask = "const pin = sheet(desk, 'Set your own PIN');\n"
        self.assertEqual(len(el.pin_server_problems("a.spec.mjs", ask)), 1)
        self.assertEqual(el.pin_server_problems("a.spec.mjs", "server.pinServer = true;\n" + ask), [])
        self.assertEqual(el.pin_server_problems("a.spec.mjs", "await see(card);"), [])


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
