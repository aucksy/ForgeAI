"""TF-253: scripts/ci/download_retry.sh tries again only when a library download was refused, never after a red test.

    python3 -m unittest discover -s scripts/ci -p 'test_download_retry.py'
"""
import os
import pathlib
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

    def test_a_missing_library_and_a_code_error_end_at_once(self):
        self.assertEqual(self.run_it(REFUSED.replace("429", "404"), 1), (7, 1))
        self.assertEqual(self.run_it("e: Unresolved reference: x", 1), (7, 1))


if __name__ == "__main__":
    unittest.main()
