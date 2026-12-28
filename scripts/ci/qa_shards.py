#!/usr/bin/env python3
"""Owner decision 17 Oct 2026 (docs/OWNER-INBOX.md #14): a whole phone run is split into pieces
("shards") that run AT THE SAME TIME on their own emulators, in ONE workflow run (qa-device.yml),
so a whole run takes ~2 h instead of ~3 h 30 min (the A..R chain is the floor). Free on a public repo.

Quality rules this file keeps:
  - The shards together hold EXACTLY the whole run's parts (run-device-qa.sh OLD_PARTS +
    UAT_PARTS + w): none missing, none twice. Read from the script itself, so a part added there
    and not here fails this check (and its test) instead of silently never running.
  - Parts that lean on the parts before them stay in the same shard, in the script's order:
    A..R is one chain (shard 1). First split runs 39015325103 / 39015326627: J..R started from the
    demo failed on both phones (J expects the demo already removed by an earlier part; K..R lean on
    J and L), so they stay after I2. BR, INV, INV-f, P0 and M passed from the demo alone
    (shard 2; P7, the large-text tours, removed by R-1050). The UAT parts and W each start from a fresh install (proven alone), so they split.
  - R-932: every whole run holds the uat chain (UAT_SPLIT) and the gate parts (GATE_SPLIT: u701, dnd, longrest,
    anim, clip), asked for or not; only `extra` mk stays opt-in and goes to the shard that holds W (mk runs after W).
  - A partial run (`only`) stays ONE piece, exactly as before (it never opens the release gate).

Usage:
  qa_shards.py matrix <only> <extra> [<affected>]   prints the GitHub matrix JSON {"include": [...]}
  qa_shards.py expected                prints the whole run's parts (one line)
  qa_shards.py check <qa-out-root>     after a whole run: every shard wrote shard-done.txt
                                       and together they ran exactly the whole run's parts and extras.
  12 Nov 2026: a whole run also holds "0-canary" (CANARY, ~10 min) and "0-affected" (the parts using what
  changed since the last green whole run); a red canary cancels every shard (R-884: only the canary; R-1069: a red part elsewhere stops nothing).
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SCRIPT = os.path.join(ROOT, "apps", "mobile", "qa", "run-device-qa.sh")

# In each shard the parts run in the script's own order (the script decides the order).
# R-1050: 9 shards, each estimated ~127-130 min (shard 1 = the A..R chain, the floor).
SHARDS = [
    ("1-history-routines", "a b c d e f g h h3 p1 p2 i link i2 j j2 j3 k l n p9 r"),
    ("2-gym-backup", "br inv invf p0 m uh ur"),
    ("3-uat-a", "un ud ue ubk ub uf ua uv ug uk"),
    # 11 Nov 2026 (gate run 43020416051): ua..uk start from a fresh install, so they moved to shard 3.
    ("4-workout", "w"),
    # "none" = no part of the whole run, only its extras (u-parts from UAT_SPLIT).
    ("5-uat-b", "none"),
    ("6-uat-c", "none"),
    # R-1050 (owner, 13 Dec 2026: "release process 100 times faster without ... compromising the accuracy"):
    # 6 shards of ~190 min became 9 of ~130 min. Same parts, same order inside a shard, nothing skipped: only
    # more emulators at the same time (12 jobs with canary + affected; GitHub Pro runs 40 at once, 18 Dec 2026).
    # More shards would not end a whole run sooner: shard 1, the A..R chain, is the floor (machine-wait).
    ("7-uat-d", "none"),
    ("8-uat-e", "none"),
    ("9-uat-f", "none"),
    # 25 Dec 2026: the nine groups were full (up to 145 min); a tenth takes the newest parts and one from each full one.
    ("10-uat-g", "none"),
]
# What the opt-in extra "uat" runs, per shard: uatc = the UAT chain itself (one piece: each flow leans on the
# one before); every u-part starts from a fresh install + the demo (each proven alone with `only`), so they
# split freely. The order inside a shard is the script's own.
UAT_SPLIT = {
    # R-1050 (13 Dec 2026): packed longest-first onto the least-loaded shard by PART_MINUTES, so every shard
    # ends near the A..R chain of shard 1 (the floor; shard 1 now carries only u701, which needs part D).
    # Was (R-884/R-932): 6 shards of ~183-196 min each, so a whole run waited ~3 h 20 min.
    "2-gym-backup": "u358 u782b u727 u1014 u728 u704",                      # 57 + gate 20 + 49 = ~126
    "3-uat-a": "u788 u792 u366 u952 usel u517 uage u484",                    # 66 + 64 = ~130
    "4-workout": "uatc u763 u630 u444 uf438a u401",                          # W 16 + uatc 72 + 26 + F438 ~20 = ~134
    "5-uat-b": "u725 ulook u917 u951 u438 u456 u862m u690 u729",             # ~132
    "6-uat-c": "u673 u576 u782 u194 u957 u1011 u775 u721 u198 u404",         # ~129
    "7-uat-d": "u454 u891 u638 u637 u634 u791 u355 u1023 u632 u76",          # ~129
    "8-uat-e": "u482 u709 u344 u436 u858 u878 u203 u501 u705 upic u239",     # ~130
    "9-uat-f": "u781 u750 u702 u439 u731 u795 u698 u452 u199 u942",          # + clip 10 = ~130
    # 25 Dec 2026: the parts of the last batches, one or two from each full group, plus uf510 (R-1164) and u1154 (R-1154).
    "10-uat-g": "uf510 u1131c u1131 u1131g u1132 u1330 u1403 u1154 u1136a u1136b u1140 u1145w u_boardkg u580 u420 u461 u862",  # ~125 (u1330: R-1330)
}
# R-932: parts every whole run adds that are NOT in the uat chain. u701 runs in shard 1 after the A..R chain (it
# leans on part D's body weights; TF-031). dnd, longrest and anim run after part M (run-device-qa.sh QA_EXTRA
# note), so in the shard that holds m; clip seeds its own demo, so it may go anywhere (R-1050: shard 9).
GATE_SPLIT = {
    "1-history-routines": "u701",
    "2-gym-backup": "dnd longrest anim",
    "9-uat-f": "clip",
}
# Minutes each piece takes on the emulator (R-884, T-11): from the "part X start" times of the green owner
# round 45789912199 (26 Nov 2026), and for the parts added since, their own `only` runs (46251536156,
# 46279839472, 46301749361, 46328633799, 46330902756, 46363711505, 46373258009, 46379674449, 46383396588,
# 46481591385, 46508304439). SHARD_BASE = a shard's own whole-run parts. test_qa_shards.py keeps every shard
# within SHARD_SLACK minutes of shard 1 (the A..R chain cannot be split). A new u-part needs its minutes here.
PART_MINUTES = {
    "uatc": 72.0,
    "u355": 7.5, "u344": 19.8, "u358": 13.2, "u366": 9.9, "usel": 6.6, "u198": 4.6, "u194": 12.1, "upic": 4.4,
    "u456": 6.8, "u461": 9.0, "u517": 4.8, "u239": 5.6, "u637": 13.7, "u634": 10.4, "u942": 2.5, "u1011": 8.5, "u1023": 6.0, "u1131": 12.0, "u1132": 7.0, "u1330": 3.0, "u1403": 5.0, "u1131g": 8.0, "u_boardkg": 7.0, "u1131c": 17.0, "u1140": 11.0, "u580": 6.0, "u1136a": 8.0, "u1136b": 9.0, "u1145w": 8.0, "u632": 4.7, "u704": 4.7,
    "u709": 20.8, "u725": 62.5, "u728": 5.2, "u630": 7.1,
    "u401": 4.0, "u199": 4.3, "u404": 3.3, "u452": 4.9, "u501": 2.5, "u438": 8.2, "u444": 4.8, "uf438a": 20.0, "u439": 15.4,
    "u436": 14.4, "u454": 35.0, "u576": 20.2, "ulook": 17.3, "uage": 4.2, "u482": 27.4, "u484": 2.4, "u203": 7.7,
    "u638": 18.0, "u690": 4.6, "u705": 5.0,
    # R-932: the parts added to every whole run. From their own `only=` runs (the "Run the workout QA" step minus
    # ~3.5 min of emulator start; the slowest green run): u673 47599795216.., u750, u702, u782, u788, u792, u731,
    # u763, u878, u917, u727, u775, u698, u891, u862, u862m, u795 (runs listed in docs/designs/R-932.md). No green
    # single run yet, so estimated from flow count and waits: u701, u76, u858, u721, u729, u781 (10 min offline),
    # u951 (R-951, 9 Dec 2026: u727-sized plus a Hevy import), u957 (R-957, 10 Dec 2026: the same import, no life events),
    # u782b, longrest (two rests asleep + a 2-min timeout), clip, anim (dnd measured in run 47260695427: ~6).
    # u917 + R-966 (10 Dec 2026): three more flows (Profile number, stale and fresh Play code), ~3 min more.
    # u1131 (R-1131, 23 Dec 2026): 7 new-phone starts, a guess until its first run.
    # u1132 (R-1132, 24 Dec 2026): one demo start, two workouts, two restarts, a guess until its first run. u1131g: 2 new phones, a guess too. u1131c (24 Dec 2026): 9 joins and 9 starts, a guess too. u1140 (R-1140, R-1298): 6 new phones, 11 minutes.
    # u_boardkg (R-1157, 25 Dec 2026): 1 new phone, one join, one workout of three sets, a guess until its first run.
    # u1154 (R-1154, 25 Dec 2026): flows c, a and b have 664 steps with their sub-flows, u951 has 594 in 10 min (with ~1 min
    # of life events), so ~12 min; a guess until its first run.
    # u1330 (R-1330, 25 Dec 2026): 1 new phone, one short flow, a guess until its first run.
    # u1403 (R-1403, 28 Dec 2026): 1 new phone, one flow, a guess until its first run.
    # u580 (R-1134, 23 Dec 2026): 1 new phone, four short calls, a guess until its first run.
    # u1136a (R-1136, 24 Dec 2026): 1 new phone, one flow, a guess until its first run. u1136b: 1 new phone, four flows, a guess too.
    # u1145w (R-1145, 24 Dec 2026): 1 new phone, one flow in three calls, a guess until its first run.
    # u420 (R-1133, 23 Dec 2026): one flow from the demo, a guess until its first run.
    # uf510 (R-1164): its two clean runs alone (51643897037, 51643971601) took 14.6 and 14.1 min with the phone's start.
    "u673": 41.0, "u750": 23.2, "u702": 19.1, "u782": 17.8, "u788": 16.5, "u792": 11.4, "u731": 10.8,
    "u763": 10.2, "u878": 9.9, "u917": 12.0, "u727": 8.5, "u775": 6.9, "u698": 6.6, "u891": 20.4, "u862": 4.0,
    "u862m": 5.0, "u795": 8.0, "u701": 8.0, "u76": 4.0, "u858": 12.0, "u721": 5.0, "u420": 4.0, "u729": 6.0, "u781": 25.0,
    "u782b": 10.0, "u791": 9.0, "u951": 10.0, "u1154": 12.0, "u957": 10.0, "u952": 8.0, "u1014": 7.0, "uf510": 12.0, "dnd": 6.0, "longrest": 10.0, "anim": 4.0, "clip": 10.0,
}
SHARD_BASE = {"1-history-routines": 122.0, "2-gym-backup": 57.0, "3-uat-a": 66.0, "4-workout": 16.0,
              "5-uat-b": 0.0, "6-uat-c": 0.0, "7-uat-d": 0.0, "8-uat-e": 0.0, "9-uat-f": 0.0, "10-uat-g": 0.0}
SHARD_SLACK = 15.0
# R-1287: parts that run only when named, each in a piece of its own next to other named parts (uload films about 85 loads,
# a guess of 45 minutes until its first run); never in UAT_SPLIT or GATE_SPLIT, which every whole run takes.
OWN_PIECE = ("uload",)
PART_MINUTES["uload"] = 45.0
# Every whole run starts a ~10-minute canary next to the shards (fresh install + demo, an empty workout, the
# What's new card, the Profile chart: the screens most flows pass through). The matrix fails fast, so a red
# canary stops every shard of the round after ~15 minutes instead of 2 h (owner, 11 Nov 2026).
CANARY = "u444 u401"
# The parts that use what changed since the last green whole run of this phone also run next to the shards
# (scripts/ci/flows_to_check.py), so they fail first; more than this many and the round itself is the check.
AFFECTED_MAX = 12


def whole_round_parts():
    """Every part of a WHOLE phone round (never flows_to_check.expected_order: it also lists run-alone parts)."""
    out = set()
    for _, parts in SHARDS:
        out |= set(parts.split())
    for split in (UAT_SPLIT, GATE_SPLIT):
        for parts in split.values():
            out |= set(parts.split())
    return out - {"none"}


def script_lists(path=SCRIPT):
    text = open(path, encoding="utf-8").read()

    def grab(name):
        m = re.search(r'^%s="([^"]*)"' % name, text, re.M)
        if not m:
            raise SystemExit("could not read %s from %s" % (name, path))
        return m.group(1).split()

    return grab("OLD_PARTS"), grab("UAT_PARTS"), grab("GATE_PARTS")


def expected(path=SCRIPT):
    old, uat, _ = script_lists(path)
    return old + uat + ["w"]


def uat_parts(path=SCRIPT):
    """The u-parts the opt-in "uat" chain calls (part_uat in the script), in its order."""
    text = open(path, encoding="utf-8").read()
    m = re.search(r"^part_uat\(\) \{(.*?)^\}", text, re.M | re.S)
    if not m:
        raise SystemExit("could not read part_uat from %s" % path)
    # part_uat_core is the chain itself ("uatc"), not a u-part.
    return [p for p in re.findall(r"^\s*part_(u\w+)\s*$", m.group(1), re.M) if p != "uat_core"]


def problems(shards=SHARDS, path=SCRIPT, gate_split=None):
    """Why these shards do not hold exactly the whole run's parts ([] = they do)."""
    gate_split = GATE_SPLIT if gate_split is None else gate_split
    want = expected(path)
    got = [p for _, parts in shards for p in parts.split() if p != "none"]
    out = []
    split = [p for parts in UAT_SPLIT.values() for p in parts.split() if p != "uatc"]
    for p in sorted(set(uat_parts(path)) - set(split)):
        out.append("u-part %s is in the uat chain but in no shard of UAT_SPLIT" % p)
    for p in sorted(set(split) - set(uat_parts(path))):
        out.append("u-part %s is in UAT_SPLIT but not in the uat chain" % p)
    for p in sorted({p for p in split if split.count(p) > 1}):
        out.append("u-part %s is in UAT_SPLIT twice" % p)
    for p in sorted(set(want) - set(got)):
        out.append("part %s is in the whole run but in no shard" % p)
    for p in sorted(set(got) - set(want)):
        out.append("part %s is in a shard but not in the whole run" % p)
    for p in sorted({p for p in got if got.count(p) > 1}):
        out.append("part %s is in more than one shard" % p)
    # R-932: the gate parts every whole run adds outside the uat chain.
    gate = [p for parts in gate_split.values() for p in parts.split()]
    names = {n for n, _ in shards}
    _, _, gate_parts = script_lists(path)
    for name in gate_split:
        if name not in names:
            out.append("GATE_SPLIT names shard %s, which is not a shard" % name)
    for p in sorted(set(gate) - set(gate_parts)):
        out.append("gate part %s is in GATE_SPLIT but not in the runner's GATE_PARTS" % p)
    for p in sorted(set(gate) & (set(split) | set(want) | {"uatc"})):
        out.append("gate part %s is in GATE_SPLIT and also in the uat chain or a shard's own parts" % p)
    for p in sorted({p for p in gate if gate.count(p) > 1}):
        out.append("gate part %s is in GATE_SPLIT twice" % p)
    return out


def shard_extras(extra, shards=SHARDS):
    """shard name -> its extras. R-932 (6 Dec 2026): every whole run holds the uat chain (UAT_SPLIT) and the gate
    parts (GATE_SPLIT), asked for or not, so no whole run can skip them (qa-autostart.yml starts whole runs with
    no extra, and phone_gate.py counts them). Any other opt-in extra (mk: random taps after W) goes with W."""
    ex = extra.replace(",", " ").split()
    always = {p for d in (UAT_SPLIT, GATE_SPLIT) for v in d.values() for p in v.split()}
    rest = [e for e in ex if e != "uat" and e not in always]
    out = {}
    for name, parts in shards:
        mine = list(rest) if "w" in parts.split() else []
        mine += GATE_SPLIT.get(name, "").split() + UAT_SPLIT.get(name, "").split()
        out[name] = " ".join(mine)
    return out


def shard_minutes(extra="", shards=SHARDS):
    """Estimated minutes of each shard of a whole run with these extras (R-884, T-11)."""
    ex = shard_extras(extra, shards)
    return {name: SHARD_BASE.get(name, 0.0) + sum(PART_MINUTES.get(p, 0.0) for p in ex[name].split())
            for name, _ in shards}


def matrix(only, extra, shards=SHARDS, affected=""):
    words = only.replace(",", " ").split()
    no_aff = "noaffected" in words  # R-1099: a re-run of one fixed part only (qa_dispatch.py --no-affected '<why>')
    only = " ".join(w for w in words if w != "noaffected")
    extra = " ".join(extra.replace(",", " ").split())
    if only:
        # R-1099 (owner 19 Dec 2026, TF-155: an OLD flow still expected the Gym tab after the landing moved, and only
        # the new part ran): next to the named parts, every part that uses what the branch changed, however many.
        # R-1099 (F438 try-out 50607538547, 20 Dec 2026): about 80 named parts in one piece ran 5 h 30 min on one
        # emulator and were cancelled at the job limit. Named parts split too, at most AFFECTED_MAX a piece; the
        # extras run once, in the first piece.
        names = list(dict.fromkeys(only.split()))
        rest = [n for n in names if n not in OWN_PIECE]
        pieces = [rest[i:i + AFFECTED_MAX] for i in range(0, len(rest), AFFECTED_MAX)] + [[n] for n in names if n in OWN_PIECE]
        out = [{"shard": "partial" if i == 0 else "partial-%d" % (i + 1), "parts": "", "only": " ".join(p),
                "extra": extra if i == 0 else ""} for i, p in enumerate(pieces)]
        named = set(names)
        aff = [p for p in affected.replace(",", " ").split() if p not in named] if not no_aff else []
        aff = list(dict.fromkeys(aff))
        # R-1099 (F438, 20 Dec 2026): one piece with every affected part ran 5+ hours on one emulator; split them
        # into pieces of at most AFFECTED_MAX parts that run side by side.
        for i in range(0, len(aff), AFFECTED_MAX):
            name = "0-affected" if i == 0 else "0-affected-%d" % (i // AFFECTED_MAX + 1)
            out.append({"shard": name, "parts": "", "only": " ".join(aff[i:i + AFFECTED_MAX]), "extra": ""})
        return {"include": out}
    ex = shard_extras(extra, shards)
    out = [{"shard": "0-canary", "parts": "", "only": CANARY, "extra": ""}]
    aff = " ".join(affected.replace(",", " ").split())
    if aff and len(aff.split()) <= AFFECTED_MAX:
        out.append({"shard": "0-affected", "parts": "", "only": aff, "extra": ""})
    for name, parts in shards:
        if parts == "none" and not ex[name]:
            continue  # an extras-only shard with nothing to run (no "uat" asked for)
        out.append({"shard": name, "parts": parts, "only": "", "extra": ex[name]})
    return {"include": out}


def check(root, shards=SHARDS, path=SCRIPT, extra=""):
    """Every shard finished (shard-done.txt) and together they ran the whole run's parts and extras."""
    errs = list(problems(shards, path))
    seen = []
    ex = shard_extras(extra, shards)
    for name, parts in shards:
        if parts == "none" and not ex[name]:
            continue
        done = os.path.join(root, name, "shard-done.txt")
        if not os.path.isfile(done):
            errs.append("shard %s has no shard-done.txt (it did not finish, or its evidence is missing)" % name)
            continue
        text = open(done, encoding="utf-8").read()
        m = re.search(r"^parts=(.*)$", text, re.M)
        ran = m.group(1).split() if m else []
        if sorted(ran) != sorted(parts.split()):
            errs.append("shard %s ran '%s', expected '%s'" % (name, " ".join(ran), parts))
        m = re.search(r"^extra=(.*)$", text, re.M)
        ran_ex = m.group(1).split() if m else []
        if sorted(ran_ex) != sorted(ex[name].split()):
            errs.append("shard %s ran the extras '%s', expected '%s'" % (name, " ".join(ran_ex), ex[name]))
        if not re.search(r"^status=0$", text, re.M):
            errs.append("shard %s ended with a failure (%s)" % (name, " ".join(text.split())))
        seen += [p for p in ran if p != "none"]
    missing = sorted(set(expected(path)) - set(seen))
    if missing:
        errs.append("parts never run: " + " ".join(missing))
    return errs


def main(argv):
    if len(argv) >= 2 and argv[1] == "matrix":
        bad = problems()
        if bad:
            print("\n".join(bad), file=sys.stderr)
            return 1
        print(json.dumps(matrix(argv[2] if len(argv) > 2 else "", argv[3] if len(argv) > 3 else "",
                                affected=argv[4] if len(argv) > 4 else "")))
        return 0
    if len(argv) == 2 and argv[1] == "expected":
        print(" ".join(expected()))
        return 0
    if len(argv) in (3, 4) and argv[1] == "check":
        errs = check(argv[2], extra=argv[3] if len(argv) > 3 else "")
        for e in errs:
            print("SHARD CHECK FAILED: " + e)
        if not errs:
            print("shard check: every shard finished green and ran every part of the whole run (%d parts) and its extras"
                  % len(expected()))
        return 1 if errs else 0
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv))
