"""List panel tests that passed only on their second try (F406 part 1, flaky-fence-honest-results, 16 Dec 2026).

Reads a Playwright JSON report (argument 1). Each test whose outcome is "flaky" (red on the first try, green on the
retry) is printed as a GitHub warning and written to the run summary ($GITHUB_STEP_SUMMARY), so a second-try pass is
never silent. It always exits 0: a test red on both tries already turned the step before it red.

    python scripts/ci/playwright_flaky.py apps/dashboard/e2e/.results/results.json
"""
import json
import os
import sys


def flaky_tests(report):
    """(file, title) for every test whose Playwright outcome is "flaky", in report order."""
    found = []

    def walk(suite, titles):
        for spec in suite.get("specs") or []:
            title = " > ".join(titles + [spec.get("title") or ""])
            for test in spec.get("tests") or []:
                if test.get("status") == "flaky":
                    found.append((spec.get("file") or suite.get("file") or "?", title))
        for child in suite.get("suites") or []:
            walk(child, titles + [child.get("title") or ""])

    # The top suites are the spec files (their title is the file name); describe blocks below add their titles.
    for file_suite in report.get("suites") or []:
        walk(file_suite, [])
    return found


def main(argv):
    path = argv[1] if len(argv) > 1 else ""
    if not path or not os.path.isfile(path):
        print("No panel report")
        return 0
    try:
        with open(path, encoding="utf-8") as f:
            report = json.load(f)
    except (OSError, ValueError) as e:
        print(f"No panel report ({e})")
        return 0
    found = flaky_tests(report)
    lines = [f"FLAKY {file} > {title}" for file, title in found]
    for line in lines:
        print(f"::warning::{line} passed on its second try")
    total = f"Panel tests that passed on the second try: {len(found)}"
    print(total)
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as f:
            for line in lines:
                f.write(line + "\n\n")
            f.write(total + "\n")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
