#!/usr/bin/env python3
"""TF-610: a database test may not compare a measured time with a plain number of seconds. The cloud machines are not
equally fast: the same work took 2.7, 4.8 and 7.4 seconds, and a limit of 5 seconds was red with no app fault. Measure a
smaller amount of the same work in the same test, and compare the two times (see 0230_stopped_coming_alert.sql).
Run: python3 -m unittest discover -s scripts/ci -p 'test_db_test_time_limits.py'"""
import os
import re
import unittest

TESTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "supabase", "tests")
# Older tests with a wide limit that was never red. Take a name out when its test is repaired; add none.
OLD = {"0189_one_alert_for_a_new_person.sql", "0223_visit_challenges.sql"}
MEASURED = re.compile(r"(\w+)\s*:=\s*[^;]*clock_timestamp\(\)\s*-\s*\w+[^;]*;", re.I)


def limits(sql):
    """PURE. The names of measured times that the text compares with a plain number, in both directions."""
    sql = re.sub(r"--[^\n]*", "", sql)
    names = sorted(set(MEASURED.findall(sql)))
    number = r"(?:interval\s*)?'?\d+(?:\.\d+)?(?:\s*(?:ms|milliseconds?|seconds?))?'?(?!\s*\*|[\w.])"
    return [n for n in names if re.search(rf"\b{n}\s*[<>]=?\s*{number}|(?<![\w.*])(?<!\* )\d+(?:\.\d+)?\s*[<>]=?\s*{n}\b", sql, re.I)]


class DbTestTimeLimits(unittest.TestCase):
    def test_a_limit_in_seconds_is_found(self):
        head = "took := extract(epoch from clock_timestamp() - t0);\n"
        self.assertEqual(limits(head + "if took > 5 then fails := 'x'; end if;"), ["took"])
        self.assertEqual(limits(head + "if 5 < took then fails := 'x'; end if;"), ["took"])
        self.assertEqual(limits("ms := extract(milliseconds from clock_timestamp() - t0); x := (ms < 1500)::text;"), ["ms"])
        self.assertEqual(limits("d := clock_timestamp() - t0; if d > interval '5 seconds' then null; end if;"), ["d"])

    def test_a_comparison_with_the_same_machine_is_free(self):
        head = "took := extract(epoch from clock_timestamp() - t0); a := extract(epoch from clock_timestamp() - t1);\n"
        self.assertEqual(limits(head + "if took > 2.5 * a then fails := 'x'; end if;"), [])
        self.assertEqual(limits(head + "if a * 3 > took then fails := 'x'; end if;"), [])
        self.assertEqual(limits(head + "if n > 5 then null; end if; -- took > 5"), [])

    def test_no_database_test_has_a_limit_in_seconds(self):
        bad = {}
        for name in sorted(os.listdir(TESTS)):
            if name.endswith(".sql"):
                with open(os.path.join(TESTS, name), encoding="utf-8") as f:
                    found = limits(f.read())
                if found:
                    bad[name] = found
        self.assertEqual(sorted(set(bad) - OLD), [], f"compare with the same work on the same machine instead: {bad}")
        self.assertEqual(sorted(OLD - set(bad)), [], "this test has no such limit now: take its name out of OLD")


if __name__ == "__main__":
    unittest.main()
