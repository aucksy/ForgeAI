"""TF-253: scripts/ci/download_retry.sh tries again only when a library download was refused, never after a red test.

    python3 -m unittest discover -s scripts/ci -p 'test_download_retry.py'
"""
import os
import pathlib
import re
import shutil
import subprocess
import tempfile
import unittest

HERE = pathlib.Path(__file__).resolve().parent
REFUSED = "> Could not GET 'https://repo.maven.apache.org/maven2/a.jar'. Received status code 429 from server: Too Many Requests"


@unittest.skipIf(not shutil.which("bash"), "needs bash")
class DownloadRetry(unittest.TestCase):
    def run_it(self, said, fails):
        """The command says `said` and fails its first `fails` runs -> (exit code, number of runs)."""
        with tempfile.TemporaryDirectory() as d:
            d = pathlib.Path(d)
            (d / "said").write_text(said + "\n", encoding="utf-8", newline="\n")
            (d / "cmd.sh").write_text('n=$(cat n 2>/dev/null || echo 0); n=$((n+1)); echo $n > n\n'
                                      f'if [ $n -le {fails} ]; then cat said; exit 7; fi\necho fine\n',
                                      encoding="utf-8", newline="\n")
            shutil.copy(HERE / "download_retry.sh", d / "retry.sh")
            r = subprocess.run(["bash", "retry.sh", "bash", "cmd.sh"], cwd=d, capture_output=True, text=True,
                               env={**os.environ, "RETRY_WAIT": "0"})
            return r.returncode, int((d / "n").read_text())

    def test_a_refused_download_is_tried_again(self):
        self.assertEqual(self.run_it(REFUSED, 1), (0, 2))

    def test_three_refusals_end_red(self):
        self.assertEqual(self.run_it(REFUSED, 9), (7, 3))

    def test_a_red_test_ends_at_once(self):
        self.assertEqual(self.run_it("12 tests completed, 1 failed", 1), (7, 1))
        self.assertEqual(self.run_it(REFUSED + "\nThere were failing tests. See the report", 1), (7, 1))

    FETCH = ("DiaryTest > {n} FAILED\n    java.lang.AssertionError at MavenArtifactFetcher.java:129\n"
             "        Caused by: java.io.IOException at HttpURLConnection.java:2059\n")
    END = "\n313 tests completed, 2 failed\n> Task :wear:testReleaseUnitTest FAILED\nThere were failing tests."

    def test_the_test_tools_own_refused_download_is_tried_again(self):   # run 51312135684
        both = self.FETCH.format(n="a") + self.FETCH.format(n="b")
        self.assertEqual(self.run_it(both + self.END, 1), (0, 2))
        self.assertEqual(self.run_it(both + "DiaryTest > c FAILED\n    java.lang.AssertionError at DiaryTest.kt:9" + self.END, 1),
                         (7, 1), "one real red test is final")

    def test_a_missing_library_and_a_code_error_end_at_once(self):
        self.assertEqual(self.run_it(REFUSED.replace("429", "404"), 1), (7, 1))
        self.assertEqual(self.run_it("e: Unresolved reference: x", 1), (7, 1))

    def test_both_watch_test_runs_use_it(self):   # 24 Dec 2026, run 51413564713: only ci.yml did
        for name in ("ci.yml", "wear-build.yml"):
            text = (HERE.parents[1] / ".github" / "workflows" / name).read_text(encoding="utf-8")
            calls = [l.strip() for l in text.splitlines() if "./gradlew " in l and not l.strip().startswith("#")]
            self.assertTrue(calls, name)
            self.assertEqual([l for l in calls if "download_retry.sh ./gradlew" not in l], [], name)
            self.assertIn("restore-keys: watch-libs-", text, name)


class EveryAppBuild(unittest.TestCase):
    def test_each_build_of_the_app_tries_a_refused_download_again(self):
        """24 Dec 2026: only ci.yml did; a refused library would have stopped a release build."""
        flows = HERE.parent.parent / ".github" / "workflows"
        bare = [f"{p.name}: {ln.strip()[:60]}" for p in sorted(flows.glob("*.yml")) for ln in p.read_text(encoding="utf-8").splitlines()
                if re.search(r"gradlew assembleRelease", ln) and "download_retry.sh" not in ln]
        self.assertEqual(bare, [])


if __name__ == "__main__":
    unittest.main()
