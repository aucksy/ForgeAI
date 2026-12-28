"""Finding a kept app from any branch (R-1099 12a A3.2, task 3.3). Seconds, no network.

Spec "Each phone's app key covers everything that builds that app" (an app built on another branch, no kept app, a
test-only change reuses the Android app / the iPhone app). Review find 2: the kept app is downloaded into the build
job itself, so the fingerprint and permission-list steps always run (the hash step is never skipped).
"""
import contextlib
import io
import sys
import unittest
from pathlib import Path

import yaml

HERE = Path(__file__).resolve().parent
WF = HERE.parents[1] / ".github" / "workflows"
sys.path.insert(0, str(HERE))
import kept_app as K  # noqa: E402

NAME = "qa-apk-abc"


def art(run_id, created, expired=False, name=NAME):
    return {"name": name, "expired": expired, "created_at": created, "workflow_run": {"id": run_id}}


def run_main(payload):
    seen = []

    def fetch(url):
        seen.append(url)
        return payload

    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        code = K.main(["kept_app.py", "find", NAME], fetch=fetch)
    return code, out.getvalue().strip(), seen


def steps_of(path, job):
    wf = yaml.safe_load(path.read_text(encoding="utf-8"))
    return wf["jobs"][job], wf["jobs"][job]["steps"]


def text(step):
    return yaml.safe_dump(step, sort_keys=False, width=10_000)


class Finder(unittest.TestCase):
    def test_the_newest_live_artifact_wins(self):
        payload = {"artifacts": [art(111, "2026-12-17T10:00:00Z"), art(333, "2026-12-19T09:00:00Z", expired=True),
                                 art(222, "2026-12-18T10:00:00Z")]}
        code, out, seen = run_main(payload)
        self.assertEqual((code, out), (0, "222"))
        self.assertIn("/actions/artifacts?name=qa-apk-abc&per_page=20", seen[0])

    def test_another_name_is_not_taken(self):
        code, out, _ = run_main({"artifacts": [art(5, "2026-12-19T00:00:00Z", name="qa-apk-abcd")]})
        self.assertEqual((code, out), (0, ""))

    def test_no_kept_app_prints_nothing_and_exits_0(self):
        for payload in ({"artifacts": []}, {"artifacts": [art(1, "2026-12-19T00:00:00Z", expired=True)]}, None):
            code, out, _ = run_main(payload)
            self.assertEqual((code, out), (0, ""), payload)

    def test_an_api_error_prints_nothing_and_exits_0(self):
        def boom(url):
            raise OSError("network down")

        out = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(io.StringIO()):
            code = K.main(["kept_app.py", "find", NAME], fetch=boom)
        self.assertEqual((code, out.getvalue()), (0, ""))


class AndroidBuildJob(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.job, cls.steps = steps_of(WF / "qa-device.yml", "build")
        cls.names = [s.get("name") for s in cls.steps]

    def step(self, name):
        return next(s for s in self.steps if s.get("name") == name)

    def test_the_two_new_steps_come_first_after_checkout(self):
        # 27 Dec 2026: with own_server the app gets another address before its key is made (test_own_server.py)
        self.assertEqual(self.names[:4], ["Checkout", "Point the app to the small server", "App key", "Find a kept app"])
        self.assertEqual(self.step("App key").get("id"), "appkey")
        self.assertEqual(self.step("Find a kept app").get("id"), "kept")
        self.assertIn("scripts/ci/app_key.py android", self.step("App key")["run"])
        self.assertIn("scripts/ci/kept_app.py find", self.step("Find a kept app")["run"])

    def test_every_build_step_is_skipped_when_an_app_is_kept(self):
        start, end = self.names.index("Set up Node"), self.names.index("Build an emulator APK (x86_64)")
        self.assertGreaterEqual(end - start, 5)
        for s in self.steps[start:end + 1]:
            cond = str(s.get("if", ""))
            self.assertIn("steps.kept.outputs.src == 'none'", cond, s["name"])
            self.assertIn("steps.kcache.outputs.cache-hit != 'true'", cond, s["name"])

    def test_the_hash_step_is_never_skipped(self):
        """Review find 2: sha256 is never empty, so "Same APK as every other shard" keeps passing."""
        for name in ("Fingerprint the APK", "Permission list of this build"):
            t = text(self.step(name))
            self.assertNotIn("steps.kept", t, name)
            self.assertNotIn("cache-hit", t, name)
            self.assertNotIn("if", self.step(name), name)
        self.assertIn("[ -f qa-build/permissions-check.txt ]", self.step("Permission list of this build")["run"])

    def test_the_kept_app_comes_from_main_cache_or_another_run(self):
        c = self.step("Kept app from main's cache")
        self.assertEqual(c.get("id"), "kcache")
        self.assertIn("actions/cache/restore@v4", c["uses"])
        self.assertIn("src == 'none'", c["if"])
        a = self.step("Kept app from another run")
        self.assertEqual(a.get("id"), "kart")
        self.assertIn("src == 'artifact'", a["if"])
        self.assertIn("run-id", a["with"])
        self.assertIn("github-token", a["with"])
        self.assertLess(self.names.index("Kept app from another run"), self.names.index("Fingerprint the APK"))

    def test_the_outputs(self):
        outs = self.job["outputs"]
        for k in ("sha256", "app_key", "app_run_id"):
            self.assertIn(k, outs)
        self.assertIn("steps.kept.outputs.run_id", outs["app_run_id"])

    def test_the_hand_over_and_main_only_cache_save(self):
        up = self.step("Hand the APK to the shards")
        self.assertIn("qa-apk-${{ steps.appkey.outputs.key }}", up["with"]["name"])
        self.assertIn("src != 'artifact'", up["if"])
        save = next(s for s in self.steps if "actions/cache/save@v4" in str(s.get("uses", "")))
        self.assertIn("github.ref == 'refs/heads/main'", save["if"])
        self.assertIn("qa-apk-${{ steps.appkey.outputs.key }}", save["with"]["key"])

    def test_the_shards_download_the_kept_app_by_key_and_run(self):
        _, steps = steps_of(WF / "qa-device.yml", "device-qa")
        get = next(s for s in steps if s.get("name") == "Get the APK built for this run")
        self.assertEqual(get["with"]["name"], "qa-apk-${{ needs.build.outputs.app_key }}")
        self.assertEqual(get["with"]["run-id"], "${{ needs.build.outputs.app_run_id }}")
        self.assertIn("github-token", get["with"])


class IphoneBuildJob(unittest.TestCase):
    def test_cache_save_on_main_only_and_an_artifact_on_every_branch(self):
        _, steps = steps_of(WF / "ios.yml", "build")
        names = [s.get("name") for s in steps]
        save = next(s for s in steps if "actions/cache/save@v4" in str(s.get("uses", "")))
        self.assertIn("github.ref == 'refs/heads/main'", save["if"])
        i = steps.index(save)
        up = steps[i + 1]
        self.assertIn("actions/upload-artifact@v4", up["uses"])
        self.assertEqual(up["with"]["name"], "${{ env.APP_KEY }}")
        self.assertEqual(up["with"]["retention-days"], 3)
        self.assertNotIn("refs/heads/main", str(up.get("if", "")))
        find = names.index("Find a kept app (R-1099)")
        self.assertLess(find, names.index("Kept app (R-874, trials only)"))
        self.assertIn("kept_app.py find", steps[find]["run"])


class OtherDownloaders(unittest.TestCase):
    def test_store_shots_and_watch_lock_take_any_kept_apk(self):
        """Every qa-apk DOWNLOAD takes `pattern: qa-apk*` (a Device QA run now names its APK qa-apk-<key>).
        store-shots.yml's own upload keeps `name: qa-apk` (an upload has no pattern): 2 downloads there, not the
        plan's 3 (builder note under task 3.3)."""
        for f, n in (("store-shots.yml", 2), ("watch-lock.yml", 1)):
            wf = yaml.safe_load((WF / f).read_text(encoding="utf-8"))
            downs = [s for job in wf["jobs"].values() for s in job.get("steps", [])
                     if "actions/download-artifact" in str(s.get("uses", ""))
                     and "qa-apk" in str((s.get("with") or {}).get("name", "")) + str((s.get("with") or {}).get("pattern", ""))]
            self.assertEqual(len(downs), n, f)
            for s in downs:
                self.assertNotIn("name", s["with"], f)
                self.assertEqual(s["with"]["pattern"], "qa-apk*", f)
                self.assertIs(s["with"]["merge-multiple"], True, f)


if __name__ == "__main__":
    unittest.main()
