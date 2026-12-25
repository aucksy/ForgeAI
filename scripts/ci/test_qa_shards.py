"""Tests for qa_shards.py: the split whole phone run (owner decision 17 Oct 2026, OWNER-INBOX #14)."""
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import qa_shards  # noqa: E402


def write(root, shard, text):
    os.makedirs(os.path.join(root, shard), exist_ok=True)
    with open(os.path.join(root, shard, "shard-done.txt"), "w", encoding="utf-8") as f:
        f.write(text)


class Shards(unittest.TestCase):
    def test_the_shards_hold_exactly_the_whole_run(self):
        self.assertEqual(qa_shards.problems(), [])
        got = [p for _, parts in qa_shards.SHARDS for p in parts.split() if p != "none"]
        self.assertEqual(sorted(got), sorted(qa_shards.expected()))

    def test_chains_stay_together_in_the_scripts_order(self):
        old, uat, _ = qa_shards.script_lists()
        shard_of = {p: name for name, parts in qa_shards.SHARDS for p in parts.split()}
        # A..R is one chain (runs 39015325103 / 39015326627: J..R from the demo alone failed).
        self.assertEqual({shard_of[p] for p in old[: old.index("r") + 1]}, {"1-history-routines"})
        # BR .. M passed from the demo alone; M (it reinstalls the app) runs last of the old parts there.
        self.assertEqual({shard_of[p] for p in old[old.index("br"):]}, {"2-gym-backup"})
        # The UAT parts and W start fresh; in shard 2 they run after M, as in the whole run.
        self.assertTrue(all(shard_of[p] != "1-history-routines" for p in uat + ["w"]))

    def test_a_part_missing_or_twice_is_caught(self):
        drop = [(n, p.replace(" m", "")) for n, p in qa_shards.SHARDS]
        self.assertIn("part m is in the whole run but in no shard", qa_shards.problems(drop))
        twice = qa_shards.SHARDS + [("5-x", "w")]
        self.assertIn("part w is in more than one shard", qa_shards.problems(twice))
        alien = qa_shards.SHARDS + [("5-x", "zz")]
        self.assertIn("part zz is in a shard but not in the whole run", qa_shards.problems(alien))

    def test_matrix_whole_run_canary_shards_extras_with_w(self):
        m = qa_shards.matrix("", "mk")["include"]
        self.assertEqual(m[0], {"shard": "0-canary", "parts": "", "only": qa_shards.CANARY, "extra": ""})
        shards = [row for row in m if row["only"] == ""]
        # R-932: every whole run holds the uat chain and the gate parts, so shards 5 and 6 always run.
        self.assertEqual([r["shard"] for r in shards], [n for n, _ in qa_shards.SHARDS])
        with_w = [row for row in m if "w" in row["parts"].split()]
        self.assertEqual(len(with_w), 1)
        # An explicit opt-in extra (mk: random taps, runs after W) still goes with W.
        self.assertIn("mk", with_w[0]["extra"].split())
        self.assertTrue(all("mk" not in row["extra"].split() for row in shards if row is not with_w[0]))

    def test_r932_a_whole_run_without_extras_holds_every_release_part(self):
        # R-932: qa-autostart.yml starts whole runs with no `extra`; they used to run no u-part at all and
        # phone_gate.py still counted them. Now `uat` is implied and the gate parts always run.
        bare = {r["shard"]: r for r in qa_shards.matrix("", "")["include"]}
        with_uat = {r["shard"]: r for r in qa_shards.matrix("", "uat")["include"]}
        self.assertEqual(bare, with_uat)
        got = {p for r in bare.values() for p in r["extra"].split()}
        self.assertTrue(set(qa_shards.uat_parts()) <= got)
        for p in ("uatc", "u701", "dnd", "longrest", "anim", "clip", "u917", "u878", "u862", "u862m"):
            self.assertIn(p, got)
        # u701 leans on part D's body weights: only where part d runs.
        self.assertIn("u701", bare["1-history-routines"]["extra"].split())
        # dnd, longrest, anim run after part M (the runner's own rule): in the shard that holds m.
        for p in ("dnd", "longrest", "anim"):
            self.assertIn(p, bare["2-gym-backup"]["extra"].split())

    def test_r932_gate_split_is_checked(self):
        self.assertEqual(qa_shards.problems(), [])
        bad = dict(qa_shards.GATE_SPLIT)
        bad["6-uat-c"] = (bad.get("6-uat-c", "") + " zz9").strip()
        self.assertTrue(any("zz9" in p for p in qa_shards.problems(gate_split=bad)))
        twice = dict(qa_shards.GATE_SPLIT)
        twice["6-uat-c"] = (twice.get("6-uat-c", "") + " u917").strip()
        self.assertTrue(any("u917" in p for p in qa_shards.problems(gate_split=twice)))

    def test_matrix_splits_the_uat_chain(self):
        m = {r["shard"]: r for r in qa_shards.matrix("", "uat,dnd")["include"]}
        # R-932: dnd is a gate part of every whole run now (shard 2, after M), never twice.
        self.assertEqual(m["4-workout"]["extra"].split()[0], "uatc")
        self.assertEqual(sum(r["extra"].split().count("dnd") for r in m.values()), 1)
        self.assertEqual(m["5-uat-b"]["parts"], "none")
        # R-884 (T-11): the u-parts spread over shards 2-6 by their minutes; together exactly the chain's.
        gate = {p for v in qa_shards.GATE_SPLIT.values() for p in v.split()}
        got = [p for r in m.values() for p in r["extra"].split() if p != "uatc" and p not in gate]
        self.assertEqual(sorted(got), sorted(qa_shards.uat_parts()))

    def test_every_u_part_has_its_minutes(self):
        # R-884 (T-11): a new u-part must say how long it runs, or the shards drift apart again.
        gate = [p for v in qa_shards.GATE_SPLIT.values() for p in v.split()]
        missing = sorted((set(qa_shards.uat_parts()) | set(gate)) - set(qa_shards.PART_MINUTES))
        self.assertEqual(missing, [], "add these to PART_MINUTES in qa_shards.py (minutes from its own only= run)")

    def test_no_shard_runs_much_longer_than_the_chain(self):
        # R-884 (T-11): was shard 5 ~233 min and shard 6 ~204 while shard 1 (the A..R chain, the floor) is ~122.
        mins = qa_shards.shard_minutes("")
        floor = mins["1-history-routines"]
        long = {k: round(v) for k, v in mins.items() if v > floor + qa_shards.SHARD_SLACK}
        self.assertEqual(long, {}, "re-pack UAT_SPLIT in qa_shards.py: these shards run over %d min" % (floor + qa_shards.SHARD_SLACK))

    def test_r932_every_chain_part_is_defined_before_the_chain_runs(self):
        # R-932 review: part_u76 was defined below the `qa_runs uat && part_uat` line, so an unsplit uat run said
        # "command not found" and went on green without it (no set -e).
        import re
        text = open(qa_shards.SCRIPT, encoding="utf-8").read()
        lines = text.splitlines()
        call = next(i for i, ln in enumerate(lines) if ln.startswith("qa_runs uat && "))
        body = re.search(r"^part_uat\(\) \{(.*?)^\}", text, re.M | re.S).group(1)
        wp4b = open(os.path.join(os.path.dirname(qa_shards.SCRIPT), "uat-wp4b.sh"), encoding="utf-8").read()
        late = []
        for fn in sorted(set(re.findall(r"^\s*(part_\w+)\s*$", body, re.M))):
            at = [i for i, ln in enumerate(lines) if ln.startswith(fn + "() {")]
            if not at and not re.search(r"^%s\(\) \{" % fn, wp4b, re.M):
                late.append(fn + " (not defined)")
            elif at and at[0] > call:
                late.append(fn)
        self.assertEqual(late, [])

    def test_r1050_shard_1_carries_only_the_chain_and_u701(self):
        # R-1050: shard 1 is the floor (the A..R chain cannot be split), so it takes no u-part; every other shard
        # ends within SHARD_SLACK of it, and no part is dropped to get there (problems() stays empty).
        self.assertEqual(qa_shards.shard_extras("")["1-history-routines"].split(), ["u701"])
        self.assertEqual(len(qa_shards.SHARDS), 10)  # 25 Dec 2026: the nine were full
        self.assertEqual(qa_shards.problems(), [])
        self.assertLessEqual(max(qa_shards.shard_minutes("").values()), 150)

    def test_r932_no_shard_nears_the_job_limit(self):
        # R-932: a fixed ceiling, not only "near shard 1" (shard 1 now carries extras too). The device-qa job stops at
        # 330 min; run 47626599069 ran ~20 min over its estimates, so no shard may be estimated over 240.
        over = {k: round(v) for k, v in qa_shards.shard_minutes("").items() if v > 240}
        self.assertEqual(over, {}, "re-pack UAT_SPLIT / GATE_SPLIT: these shards are estimated over 240 min")

    def test_matrix_affected_piece(self):
        m = qa_shards.matrix("", "", affected="u401,u438,u336")["include"]
        self.assertEqual(m[1], {"shard": "0-affected", "parts": "", "only": "u401 u438 u336", "extra": ""})
        many = ",".join(qa_shards.expected()[: qa_shards.AFFECTED_MAX + 1])
        self.assertFalse(any(r["shard"] == "0-affected" for r in qa_shards.matrix("", "", affected=many)["include"]))
        self.assertFalse(any(r["shard"] == "0-affected" for r in qa_shards.matrix("", "")["include"]))

    def test_matrix_partial_run_is_one_piece(self):
        m = qa_shards.matrix("uf, uk", "")["include"]
        self.assertEqual(m, [{"shard": "partial", "parts": "", "only": "uf uk", "extra": ""}])

    def test_partial_run_also_runs_the_old_tests_of_the_changed_screens(self):
        # R-1099 (owner, 19 Dec 2026, TF-155: an OLD flow still expected the Gym tab after the landing moved, and only
        # the new part was run): a partial run adds, next to it, every part that uses what the branch changed.
        m = qa_shards.matrix("uf", "", affected="u401,uf,u917")["include"]
        self.assertEqual(m, [{"shard": "partial", "parts": "", "only": "uf", "extra": ""},
                             {"shard": "0-affected", "parts": "", "only": "u401 u917", "extra": ""}])
        many = ",".join(qa_shards.expected()[: qa_shards.AFFECTED_MAX + 3])
        aff = [r for r in qa_shards.matrix("uf", "", affected=many)["include"] if r["shard"].startswith("0-affected")]
        self.assertEqual(sum(len(r["only"].split()) for r in aff), len([p for p in many.split(",") if p != "uf"]),
                         "a partial run runs EVERY affected part, not only the first AFFECTED_MAX")

    def test_many_affected_parts_split_into_pieces_of_affected_max(self):
        # R-1099 (F438, 20 Dec 2026: one 0-affected piece held every affected part and ran 5+ hours on one emulator)
        many = qa_shards.expected()[: qa_shards.AFFECTED_MAX * 2 + 3]
        rows = [r for r in qa_shards.matrix("uf", "", affected=",".join(many))["include"] if r["shard"] != "partial"]
        self.assertEqual([r["shard"] for r in rows], ["0-affected", "0-affected-2", "0-affected-3"])
        self.assertTrue(all(len(r["only"].split()) <= qa_shards.AFFECTED_MAX for r in rows))
        got = [w for r in rows for w in r["only"].split()]
        self.assertEqual(got, [p for p in dict.fromkeys(many) if p != "uf"], "every affected part runs once")

    def test_many_named_parts_split_into_pieces_of_affected_max(self):
        # R-1099 (F438 try-out 50607538547, 20 Dec 2026): the NAMED parts (about 80) stayed in one "partial" piece,
        # ran 5 h 30 min on one emulator and were cancelled at the job limit. They split like the affected parts.
        many = qa_shards.expected()[: qa_shards.AFFECTED_MAX * 2 + 3]
        rows = [r for r in qa_shards.matrix(",".join(many), "mk", affected="")["include"]]
        self.assertEqual([r["shard"] for r in rows], ["partial", "partial-2", "partial-3"])
        self.assertTrue(all(len(r["only"].split()) <= qa_shards.AFFECTED_MAX for r in rows))
        self.assertEqual([w for r in rows for w in r["only"].split()], list(dict.fromkeys(many)),
                         "every named part runs once, in order")
        self.assertEqual([r["extra"] for r in rows], ["mk", "", ""], "the extras run once, in the first piece")

    def test_noaffected_token_runs_only_the_named_parts(self):
        m = qa_shards.matrix("uf noaffected", "", affected="u401")["include"]
        self.assertEqual(m, [{"shard": "partial", "parts": "", "only": "uf", "extra": ""}])

    def test_check_passes_only_when_every_shard_finished_green(self):
        with tempfile.TemporaryDirectory() as root:
            ex = qa_shards.shard_extras("")  # R-932: every whole run carries its split parts
            for name, parts in qa_shards.SHARDS:
                write(root, name, "parts=%s\nextra=%s\nstatus=0\n" % (parts, ex[name]))
            self.assertEqual(qa_shards.check(root), [])
            name, parts = qa_shards.SHARDS[1]
            write(root, name, "parts=%s\nextra=%s\nstatus=1\n" % (parts, ex[name]))
            self.assertTrue(any("ended with a failure" in e for e in qa_shards.check(root)))
            os.remove(os.path.join(root, name, "shard-done.txt"))
            errs = qa_shards.check(root)
            self.assertTrue(any("has no shard-done.txt" in e for e in errs))
            self.assertTrue(any(e.startswith("parts never run: ") and " m" in " " + e for e in errs))

    def test_check_catches_a_shard_that_ran_other_parts(self):
        with tempfile.TemporaryDirectory() as root:
            ex = qa_shards.shard_extras("")
            for name, parts in qa_shards.SHARDS:
                write(root, name, "parts=%s\nextra=%s\nstatus=0\n" % (parts, ex[name]))
            name, parts = qa_shards.SHARDS[0]
            write(root, name, "parts=%s\nextra=%s\nstatus=0\n" % (parts.replace(" i2", ""), ex[name]))
            errs = qa_shards.check(root)
            self.assertTrue(any("shard 1-history-routines ran" in e for e in errs))
            self.assertTrue(any(e == "parts never run: i2" for e in errs))

    def test_check_wants_the_split_uat_extras(self):
        ex = qa_shards.shard_extras("uat")
        with tempfile.TemporaryDirectory() as root:
            for name, parts in qa_shards.SHARDS:
                write(root, name, "parts=%s\nextra=%s\nstatus=0\n" % (parts, ex[name]))
            self.assertEqual(qa_shards.check(root, extra="uat"), [])
            write(root, "6-uat-c", "parts=none\nextra=u401\nstatus=0\n")
            self.assertTrue(any("shard 6-uat-c ran the extras" in e for e in qa_shards.check(root, extra="uat")))
            os.remove(os.path.join(root, "5-uat-b", "shard-done.txt"))
            self.assertTrue(any("5-uat-b" in e for e in qa_shards.check(root, extra="uat")))

    def test_the_uat_split_covers_the_chain(self):
        split = [p for v in qa_shards.UAT_SPLIT.values() for p in v.split() if p != "uatc"]
        self.assertEqual(sorted(split), sorted(qa_shards.uat_parts()))
        self.assertEqual(len(split), len(set(split)))

    def test_the_runner_knows_shards(self):
        text = open(qa_shards.SCRIPT, encoding="utf-8").read()
        self.assertIn('QA_SHARD_LIST=$(qa_list "${QA_SHARD:-}")', text)
        self.assertIn("shard-done.txt", text)
        # A shard is part of a whole run: a missing server function still FAILS it (U-G4).
        self.assertIn('if [ -z "$QA_ONLY_LIST" ]; then\n    status=1', text)

    def test_the_workflow_builds_once_and_checks_every_shard(self):
        wf = open(os.path.join(qa_shards.ROOT, ".github", "workflows", "qa-device.yml"), encoding="utf-8").read()
        self.assertEqual(wf.count("./gradlew assembleRelease"), 1)
        # R-884, R-1069: only a red canary stops the round; a red part elsewhere stops nothing.
        self.assertIn("fail-fast: false", wf)
        self.assertIn("if: failure() && matrix.shard == '0-canary'", wf)
        self.assertIn("actions/runs/${{ github.run_id }}/cancel", wf)
        self.assertNotIn("re-run the failed (and cancelled) jobs", wf)
        # R-1050 (plan review A5): a newer whole run waits; it never cancels a running one (a nightly).
        self.assertIn("cancel-in-progress: false", wf)
        self.assertNotIn("cancel-in-progress: true", wf)
        # R-1069 (17 Dec 2026): every part of a whole round runs to its end; the gate re-runs only the red parts.
        self.assertNotIn("QA_FAILFAST=", wf)
        self.assertIn("needs.build.outputs.sha256", wf)
        self.assertIn('python3 scripts/ci/qa_shards.py check qa-out "${{ inputs.extra }}"', wf)
        self.assertIn('QA_SHARD="${{ matrix.parts }}"', wf)

    def test_uload_runs_only_when_named_and_in_a_piece_of_its_own(self):
        # R-1287: about 85 films; a normal whole run must never take it.
        self.assertNotIn("uload", qa_shards.whole_round_parts())
        self.assertNotIn("uload", " ".join(i["only"] + i["extra"] for i in qa_shards.matrix("", "")["include"]).split())
        self.assertEqual([i["only"] for i in qa_shards.matrix("u1154,uload,u951", "")["include"]], ["u1154 u951", "uload"])
        self.assertEqual([i["shard"] for i in qa_shards.matrix("uload,noaffected", "", affected="u951")["include"]], ["partial"])
        self.assertEqual(qa_shards.PART_MINUTES["uload"], 45.0)


if __name__ == "__main__":
    unittest.main()
