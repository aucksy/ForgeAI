#!/usr/bin/env python3
"""R-1099 faster-release-check D1: every name in must_pass.json is a real test that runs every night, and no heading of
the owner's list is lost or empty. A typed-wrong name would otherwise be "not proven" for good, or never block.

Run: python3 -m unittest discover -s scripts/ci -p 'test_must_pass.py'
"""
import ast
import copy
import json
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import nightly  # noqa: E402
import qa_shards  # noqa: E402

FLOWS = os.path.join(HERE, "..", "..", ".github", "workflows")
# The list he said yes to on 23 Dec 2026, 08:08 IST. A heading leaves only with his yes.
HEADINGS = {"sign_up", "gym_join", "workout", "saved_data", "money", "member_and_desk", "gym_privacy", "app_updates",
            "crashes"}
BOTH_PHONES = {"ci_job", "scan"}  # one proof for Android and iPhone


def workflow(name):
    with open(os.path.join(FLOWS, name), encoding="utf-8") as f:
        return f.read()


def whole_round_parts():
    """Every part of a WHOLE phone round (never flows_to_check.expected_order: it also lists run-alone parts)."""
    out = set()
    for _, parts in qa_shards.SHARDS:
        out |= set(parts.split())
    for split in (qa_shards.UAT_SPLIT, qa_shards.GATE_SPLIT):
        for parts in split.values():
            out |= set(parts.split())
    return out - {"none"}


def iphone_names(text):
    """(names of a whole iPhone run, names that run only as a trial), from ios.yml's own "Check groups" step."""
    groups = ast.literal_eval(re.search(r"\n\s+groups = (\[.*?\n\s+\])\n", text, re.S).group(1))
    trial = ast.literal_eval(re.search(r"\n\s+trial_only = (\{.*?\})\n", text, re.S).group(1))
    every = {n for _, names in groups for n in names}
    return every - trial, trial


def problems(cfg, android, iphone, ci_text, release_text):
    """PURE. Why the list is wrong (empty = fine)."""
    out, heads, later = [], cfg.get("headings") or {}, cfg.get("_not_proven_yet") or {}
    out += [f"heading {h} is missing" for h in sorted(HEADINGS - set(heads))]
    out += [f"heading {h} is not on the owner's list" for h in sorted(set(heads) - HEADINGS)]
    for h, proofs in heads.items():
        if not proofs or not all(proofs.values()):
            out.append(f"heading {h} is empty")
        for n in proofs.get("android") or []:
            if n not in android:
                out.append(f"{h}: {n} is no part of a whole phone round")
        for n in proofs.get("iphone") or []:
            if n not in iphone:
                out.append(f"{h}: {n} is in no whole iPhone run and not in the night set")
        for kind, text in (("ci_job", ci_text), ("release_job", release_text)):
            if proofs.get(kind) and not re.search(rf"^  {re.escape(proofs[kind])}:\s*$", text, re.M):
                out.append(f"{h}: no job {proofs[kind]} in its workflow")
        if proofs.get("journeys") not in (None, "whole"):
            out.append(f"{h}: journeys must be \"whole\"")
        if not proofs.get("iphone") and not set(proofs) & BOTH_PHONES and not any(
                w.get("heading") == h and w.get("kind") == "iphone" for w in later.values()):
            out.append(f"{h}: no iPhone proof, and _not_proven_yet does not say so")
    named = {n for p in heads.values() for k in ("android", "iphone") for n in p.get(k) or []}
    out += [f"{n} is on the list and in _not_proven_yet" for n in sorted(named & set(later))]
    return out


class MustPass(unittest.TestCase):
    def setUp(self):
        with open(os.path.join(HERE, "must_pass.json"), encoding="utf-8") as f:
            self.cfg = json.load(f)
        self.whole, self.trial = iphone_names(workflow("ios.yml"))
        self.night = {n for only in nightly.IOS_NIGHT for n in only.split(",")}
        self.rest = (whole_round_parts(), self.whole | self.night, workflow("ci.yml"), workflow("release-apk.yml"))

    def test_the_real_list_names_only_tests_that_run_every_night(self):
        self.assertEqual(problems(self.cfg, *self.rest), [])

    def test_the_night_set_holds_only_real_trial_names(self):
        self.assertEqual(self.night - self.trial, set())

    def bad(self, change):
        cfg = copy.deepcopy(self.cfg)
        change(cfg["headings"])
        return " | ".join(problems(cfg, *self.rest))

    def test_an_unknown_name_fails(self):
        self.assertIn("u1015 is no part", self.bad(lambda h: h["gym_join"]["android"].append("u1015")))
        self.assertIn("ios-r9 is in no whole iPhone run", self.bad(lambda h: h["workout"]["iphone"].append("ios-r9")))
        self.assertIn("no job databse", self.bad(lambda h: h["gym_privacy"].update(ci_job="databse")))

    def test_a_run_alone_part_and_a_trial_outside_the_night_set_fail(self):
        # u336 is in flows_to_check.expected_order but in no whole round, so it would be "not proven" for good.
        self.assertIn("u336 is no part", self.bad(lambda h: h["workout"]["android"].append("u336")))
        self.assertIn("ios-r791 is in no whole", self.bad(lambda h: h["workout"]["iphone"].append("ios-r791")))

    def test_a_missing_or_empty_heading_fails(self):
        self.assertIn("heading money is missing", self.bad(lambda h: h.pop("money")))
        self.assertIn("heading money is empty", self.bad(lambda h: h.update(money={})))
        self.assertIn("heading money is empty", self.bad(lambda h: h["money"].update(android=[])))

    def test_a_heading_with_no_iphone_proof_must_say_so(self):
        self.assertIn("money: no iPhone proof", self.bad(lambda h: h["money"].pop("iphone")))


if __name__ == "__main__":
    unittest.main()
