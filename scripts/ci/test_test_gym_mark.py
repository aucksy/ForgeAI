"""R-653 (C-01, 29 Nov 2026): the guard for the family "test gyms recognised by their name".

1. Every place a test run makes a gym on the live server (demo_start_gym / gym_create_online under apps/mobile/qa)
   also MARKS it as a test gym (xj_server.mark_test_gym, `qa_gyms.py register` or `qa_gyms.py mark`), so the night
   job can delete it by the mark.
2. Nothing recognises a test or demo gym by a NAME or owner-number pattern any more: not HQ (testKind), not the
   night job (the newest hq_purge_qa_gyms), not the phone-test gym maker.
Seconds; reads files only.
"""
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
QA = ROOT / "apps" / "mobile" / "qa"
MAKERS = re.compile(r"\b(demo_start_gym|gym_create_online)\b")
MARKS = re.compile(r"mark_test_gym|qa_gyms\.py\"? (register|mark)\b")


def code_lines(path):
    """(line number, text) of lines that are not comments or docstring prose."""
    out = []
    in_doc = False
    for n, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        s = line.strip()
        quotes = line.count('"""') if path.suffix == ".py" else 0
        if quotes:
            if quotes % 2 == 1:
                in_doc = not in_doc
            continue
        if in_doc or s.startswith("#"):
            continue
        out.append((n, line))
    return out


class TestGymMark(unittest.TestCase):
    def test_every_gym_a_test_makes_is_marked(self):
        missing = []
        for path in sorted(list(QA.glob("*.py")) + list(QA.glob("*.sh"))):
            lines = code_lines(path)
            for i, (n, line) in enumerate(lines):
                if not MAKERS.search(line) or "rpc(" not in line and "curl" not in line and "_rpc " not in line:
                    continue
                window = " ".join(t for _, t in lines[i:i + 40])
                if not MARKS.search(window):
                    missing.append(f"{path.relative_to(ROOT)}:{n}")
        self.assertEqual(missing, [], "a test makes a gym here but never marks it as a test gym (R-653)")

    def test_found_the_known_makers(self):
        # The check above must really look at the places that make gyms (a check that finds nothing proves nothing).
        found = set()
        for path in list(QA.glob("*.py")) + list(QA.glob("*.sh")):
            for _, line in code_lines(path):
                if MAKERS.search(line) and ("rpc(" in line or "curl" in line or "_rpc " in line):
                    found.add(path.name)
        for name in ("qa_gyms.py", "xj_server.py", "run-device-qa.sh", "run-store-shots.sh"):
            self.assertIn(name, found)

    def test_nothing_goes_by_a_gym_name(self):
        hq = (ROOT / "apps" / "hq" / "public" / "logic.js").read_text(encoding="utf-8")
        self.assertNotRegex(hq, r"TEST_NAME|DEMO_NAME|98765000")
        migrations = sorted((ROOT / "supabase" / "migrations").glob("*.sql"))
        newest = [p for p in migrations if "function public.hq_purge_qa_gyms()" in p.read_text(encoding="utf-8")][-1]
        body = newest.read_text(encoding="utf-8")
        body = body[body.index("function public.hq_purge_qa_gyms()"):]
        body = body[:body.index("$$;")]
        self.assertNotIn("name like", body.lower())
        self.assertIn("is_test", body)
        maker = (QA / "qa_gyms.py").read_text(encoding="utf-8")
        self.assertNotIn('startswith("QA ")', maker)


if __name__ == "__main__":
    unittest.main()
