"""The shared Actions cache stays under 10 GB (R-1099 12a A3.3, task 3.4). Seconds, no network.

Spec "The shared cache stays under 10 GB" (a branch lands, a Gradle cache on a branch, the budget is reached, after
the build, still works: main's Gradle cache).
"""
import sys
import unittest
from pathlib import Path

import yaml

HERE = Path(__file__).resolve().parent
WF = HERE.parents[1] / ".github" / "workflows"
sys.path.insert(0, str(HERE))
import cache_budget as C  # noqa: E402

GB = 1_000_000_000
MAIN = "refs/heads/main"


def cache(i, key, ref, size, day):
    return {"id": i, "key": key, "ref": ref, "sizeInBytes": int(size), "createdAt": f"2026-12-{day:02d}T00:00:00Z"}


def measured_list():
    """Shaped like 18 Dec 2026's list: 10.70 GB; 67 kept iPhone apps (3.01 GB), Gradle 5.55 GB, npm 2.13 GB."""
    out = [cache(1, "gradle-Linux-old", MAIN, 1.85 * GB, 1), cache(2, "gradle-Linux-new", MAIN, 1.85 * GB, 10),
           cache(3, "gradle-Linux-x", "refs/heads/preview/main", 1.85 * GB, 9),
           cache(4, "node-cache-Linux-x64-npm-a", MAIN, 1.22 * GB, 2),
           cache(5, "node-cache-macOS-arm64-npm-b", MAIN, 0.91 * GB, 3)]
    for n in range(67):
        out.append(cache(100 + n, f"ios-app-{n:03d}", f"refs/heads/land/c{n}", 3.01 * GB / 67, 1 + n % 28))
    return out


class Budget(unittest.TestCase):
    def test_over_budget_deletes_the_oldest_kept_apps_until_under(self):
        caches = measured_list()
        total = sum(c["sizeInBytes"] for c in caches)
        self.assertAlmostEqual(total / GB, 10.69, places=1)
        gone = C.to_delete(caches)
        self.assertTrue(gone)
        by_id = {c["id"]: c for c in caches}
        self.assertTrue(all(by_id[i]["key"].startswith(("ios-app-", "qa-apk-")) for i in gone))
        left = total - sum(by_id[i]["sizeInBytes"] for i in gone)
        self.assertLess(left, 9.5e9)
        self.assertGreaterEqual(left + by_id[gone[-1]]["sizeInBytes"], 9.5e9, "no more than needed")
        kept_apps = [c for c in caches if c["key"].startswith("ios-app-")]
        oldest = sorted(kept_apps, key=lambda c: c["createdAt"])[:len(gone)]
        self.assertEqual(sorted(gone), sorted(c["id"] for c in oldest))
        self.assertNotIn(2, gone)
        self.assertNotIn(4, gone)
        self.assertNotIn(5, gone)

    def test_under_budget_deletes_nothing(self):
        caches = [cache(1, "gradle-Linux-a", MAIN, 2 * GB, 1), cache(2, "ios-app-a", "refs/heads/x", 6 * GB, 1)]
        self.assertEqual(C.to_delete(caches), [])

    def test_never_main_newest_gradle_or_main_npm_even_when_still_over(self):
        caches = [cache(1, "gradle-Linux-a", MAIN, 5 * GB, 1), cache(2, "gradle-Linux-b", MAIN, 5 * GB, 2),
                  cache(3, "node-cache-Linux-x64-npm-a", MAIN, 1 * GB, 1), cache(4, "qa-apk-k", "refs/heads/y", 1, 1)]
        gone = C.to_delete(caches)
        self.assertEqual(gone, [4])
        self.assertTrue(C.protected(caches[1], caches))
        self.assertFalse(C.protected(caches[0], caches))
        self.assertTrue(C.protected(caches[2], caches))


class Landed(unittest.TestCase):
    def test_a_gone_branch_is_landed_and_an_open_one_is_not(self):
        caches = [cache(1, "ios-app-a", "refs/heads/land/x", 1, 1), cache(2, "ios-app-b", "refs/heads/land/y", 1, 1),
                  cache(3, "gradle-Linux-a", MAIN, 1, 1), cache(4, "qa-apk-c", "refs/heads/preview/z", 1, 1),
                  cache(5, "x", "refs/pull/3/merge", 1, 1)]
        self.assertEqual(C.landed(caches, {"land/y": "abc"}), [1])

    def test_an_open_branch_already_in_main_is_landed(self):
        caches = [cache(2, "ios-app-b", "refs/heads/land/y", 1, 1)]
        self.assertEqual(C.landed(caches, {"land/y": "abc"}, merged={"land/y"}), [2])


class Workflows(unittest.TestCase):
    def test_preview_has_no_gradle_cache_on_branches(self):
        text = (WF / "preview.yml").read_text(encoding="utf-8")
        self.assertNotIn("cache: gradle", text)
        steps = yaml.safe_load(text)["jobs"]["build"]["steps"]
        names = [s.get("name") for s in steps]
        restore = next(s for s in steps if "actions/cache/restore@v4" in str(s.get("uses", "")))
        save = next(s for s in steps if "actions/cache/save@v4" in str(s.get("uses", "")))
        self.assertNotIn("if", restore)
        self.assertIn("~/.gradle/caches", restore["with"]["path"])
        self.assertIn("gradle-${{ runner.os }}-", restore["with"]["restore-keys"])
        self.assertEqual(save["with"]["key"], restore["with"]["key"])
        self.assertIn("github.ref == 'refs/heads/main'", save["if"])
        build = names.index("Build the MettleUp Preview APK")
        self.assertLess(steps.index(restore), build)
        self.assertGreater(steps.index(save), build)
        budget = next(s for s in steps if "cache_budget.py" in str(s.get("run", "")))
        self.assertGreater(steps.index(budget), steps.index(save))

    def test_ios_and_land_run_the_budget(self):
        ios = yaml.safe_load((WF / "ios.yml").read_text(encoding="utf-8"))["jobs"]["build"]
        self.assertEqual(ios["permissions"]["actions"], "write")
        steps = ios["steps"]
        save = next(s for s in steps if "actions/cache/save@v4" in str(s.get("uses", "")))
        budget = next(s for s in steps if "cache_budget.py" in str(s.get("run", "")))
        self.assertGreater(steps.index(budget), steps.index(save))
        land = yaml.safe_load((WF / "land.yml").read_text(encoding="utf-8"))["jobs"]["land"]["steps"]
        names = [s.get("name") for s in land]
        drop = next(s for s in land if "cache_budget.py --drop-landed" in str(s.get("run", "")))
        self.assertGreater(land.index(drop), names.index("Land what is green"))

    def test_the_land_step_is_never_red_before_the_script_reaches_main(self):
        # Land robot run 50366271021 (18 Dec 2026) went red: the step checks out the robot's commit (main), which did
        # not hold cache_budget.py yet. Until it lands, the step says so and passes.
        land = yaml.safe_load((WF / "land.yml").read_text(encoding="utf-8"))["jobs"]["land"]["steps"]
        run = next(s for s in land if "cache_budget.py --drop-landed" in str(s.get("run", "")))["run"]
        guard = run.find("[ -f scripts/ci/cache_budget.py ] ||")
        self.assertGreater(guard, run.find('git checkout --quiet --force --detach "$ROBOT_SHA"'))
        self.assertLess(guard, run.find("python3 scripts/ci/cache_budget.py --drop-landed"))


if __name__ == "__main__":
    unittest.main()
