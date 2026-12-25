"""Only the red test runs again (R-1293; owner, 25 Dec 2026: "running only the failed test because the test was wrong
and not the whole test"). The rules land.py uses when a push repairs only phone-test FLOWS: a part that already passed
on the same app, with the same flow files, keeps its pass; everything else runs again. Plan:
openspec/changes/only-red-again. The results of one part are read by phone_gate.py's readers (no second reader).

A pass is never guessed: a run that cannot be read, was cut off, or found a crash keeps nothing.
"""
from __future__ import annotations

import ast
import re
import urllib.error

import phone_gate as pg

FLOW_DIRS = ("apps/mobile/qa/", ".maestro/")
# A run's name carries its parts, and the robot finds its own runs by name. The longest name seen whole on GitHub has
# about 300 letters (the iPhone group of 25 Dec 2026), so more parts than this = the whole run, as before.
MANY_AGAIN = 40
CHAIN = "a b c d e f g h h3 p1 p2 i link i2 j j2 j3 k l n p9 r".split()  # flows_to_check.CHAIN (a test compares them)
# qa_shards.matrix: without this word a partial run also runs every part the branch touches (piece 0-affected).
NO_AFFECTED = "noaffected"
KEY_END = re.compile(r" \[land ([0-9a-f]{12})\]$")


# The iPhone flows of MettleUp Plus: one step of ios.yml runs this folder, and nothing else does (a test reads the
# real files). Their part is an iPhone name, so on the other lanes they touch nobody.
PLUS_FLOWS, PLUS_PART = ".maestro/ios/", "ios-r899-plus"


def is_flow(path):
    """PURE. A phone-test flow file: it is never built into the app."""
    return path.startswith(FLOW_DIRS) and path.endswith((".yaml", ".yml"))


# What builds or runs the phone tests. A script that none of these names, also not through another script, is a check
# of ci.yml only.
PHONE_FILES = (".github/workflows/qa-device.yml", ".github/workflows/ios.yml", ".github/workflows/qa-journeys.yml",
               ".github/actions", "apps/mobile/qa", "apps/mobile/scripts", "apps/mobile/plugins",
               "apps/mobile/package.json")
CODE_TESTS = "apps/mobile/test/"  # vitest: never built into the app, no phone run reads them
SCRIPTS = "scripts/ci/"
TOOLS = {"test_faults"}  # named like a test, but the phone runs' own scripts import it (a test reads the real files)


def check_only(path, namers, deep=60):
    """PURE. A changed file that is not in the app and that no phone run uses: a code test, or a script of ci.yml's
    checks. Most repairs of a wrong test bring one (the lock), and it must not start the whole round again.
    namers(word) = the files under PHONE_FILES that have the word, and the scripts of scripts/ci that use that script.
    When in doubt: False."""
    if path.startswith(CODE_TESTS):
        return True
    if not path.startswith(SCRIPTS) or not path.endswith(".py"):
        return False
    seen, todo = {path}, [path]
    while todo:
        name = todo.pop().rsplit("/", 1)[-1][:-3]
        for f in namers(name):
            if not f.startswith(SCRIPTS):
                return False
            # a test is part of a phone run only when a phone file starts it itself; a list of test names is no use
            if f not in seen and f.endswith((".py", ".sh")) and (name in TOOLS or not name.startswith("test_")):
                seen.add(f)
                todo.append(f)
        if len(seen) > deep:
            return False
    return True


def round_parts(text):
    """PURE. Every part of a whole Android round, from the text of a branch's own qa_shards.py (read, never run). The
    robot's copy is main's: it does not know a part that the branch adds. None = not readable."""
    got = {}
    try:
        for n in ast.parse(text).body:
            if isinstance(n, ast.Assign) and getattr(n.targets[0], "id", "") in ("SHARDS", "UAT_SPLIT", "GATE_SPLIT"):
                got[n.targets[0].id] = ast.literal_eval(n.value)
        lists = [ps for _, ps in got["SHARDS"]] + [*got["UAT_SPLIT"].values(), *got["GATE_SPLIT"].values()]
        return ({p for ps in lists for p in ps.split()} - {"none"}) or None
    except (SyntaxError, ValueError, KeyError, TypeError, AttributeError):
        return None


def key_of(run):
    m = KEY_END.search(run.get("display_title") or "")
    return m.group(1) if m else None


def lane_of(item):
    """PURE. default | owner | ios | journeys."""
    if item["id"].startswith("android-"):
        return item["id"][len("android-"):]
    return "journeys" if item["id"] == "journeys" else "ios"


def item_parts(item, whole):
    """PURE. The names an item must prove. whole = every part of a whole Android round."""
    lane = lane_of(item)
    if lane == "journeys":
        return ["journeys"]
    only = item["inputs"].get("only")
    return only.split(",") if only else sorted(whole)


def covers(run, lane, parts):
    """PURE. The parts of this item that a run ran, by its name."""
    title = KEY_END.sub("", run.get("display_title") or "")
    if lane == "journeys":
        return set(parts) if pg.journey_run(title) else set()
    if lane == "ios":
        m = pg.IOS_TRIAL_TITLE.match(title)
        return set(parts) & set(m.group(1).split(",")) if m else set()
    if not title.startswith("Device QA ("):
        return set()
    if pg.partial_kind(title) == lane:
        return set(parts) & {p.lower() for p in pg.partial_parts(title)}
    return set(parts) if pg.run_kind(title) == lane else set()


def touched(changed, own, alive, reach, lane, parts):
    """PURE. (the parts whose flow files differ between an old run and the new head, "") or (None = keep nothing, why).
    changed: flow files with other content; own: the files the branch itself changes (then or now); alive: the flow
    files of the new head; reach: flows_to_check.part_flows() of the new head.
    A flow that is gone and that nothing names any more touches nobody: whoever called it changed too. A flow that
    runs outside the parts, or an iPhone flow under .maestro/, touches every part, also when main changed it."""
    plus = {PLUS_PART} & set(parts) if any(p.startswith(PLUS_FLOWS) for p in changed) else set()
    changed = [p for p in changed if not p.startswith(PLUS_FLOWS)]
    names = {p.rsplit("/", 1)[-1] for p in changed}
    side = reach["ios"] if lane == "ios" else {"journeys": reach["journeys"]} if lane == "journeys" else reach["android"]
    here = {f for fs in side.values() for f in fs}
    known = {f for m in (reach["android"], reach["ios"], {"j": reach["journeys"]}) for fs in m.values() for f in fs}
    shared = set(reach["outside_ios" if lane == "ios" else "outside_android"]) if lane != "journeys" else set()
    for p in sorted(set(changed)):
        name = p.rsplit("/", 1)[-1]
        if name in shared or lane == "ios" and p.startswith(".maestro/"):
            return None, f"{name} is used outside the parts"
        if p in own and p in alive and (name not in known or p != "apps/mobile/qa/" + name):
            return None, f"no part is known for {name}"
    # a part with no known flow file (the runner makes its flows' names up as it goes) is touched by every change but
    # that of a flow only another lane runs
    loose = {n for n in names if n in here or n not in known}
    return plus | {q for q in parts if (names & set(side[q]) if side.get(q) else loose)}, ""


def states_of(run, lane, parts):
    """{part: state} of a FINISHED run, by phone_gate's readers: the newest attempt, the worst of its jobs. {} = it
    proves nothing. A red Android run also names the parts it ran beside `parts` (piece 0-affected, a chain part). A green run passed every part it names (the robot's rule since R-1067). An error that may pass
    (network, limit) is raised; a log that is gone (404, 410) proves nothing."""
    if run.get("conclusion") == "success":
        return {p: "green" for p in covers(run, lane, parts)}
    if run.get("conclusion") not in pg.RED_END or lane == "journeys":
        return {}
    run = {**run, "run_attempt": 1}  # no earlier tries: the jobs list already holds the newest try of every job
    named = set()
    try:
        if lane == "ios":
            why, recs = pg.ios_records(run, False)
            if why:
                return {}
        else:
            jobs, matrix, logs = pg.round_reader(run)
            if pg.partial_kind(KEY_END.sub("", run.get("display_title") or "")):
                # A partial run has several pieces too (12 parts each, and 0-affected); its report job checks no parts,
                # so only its own red (more than 2 start-state resets) says something, and it names nobody.
                logs = dict(logs)
                if pg.RESETS_RED.search(logs.pop(pg.REPORT_LOG, None) or ""):
                    return {}
            why, pieces = pg.round_pieces(jobs, matrix, run)
            if why:
                return {}
            # a re-run piece that passed counts, as a run that is green on its second attempt always did here
            recs, named = pg.round_records(run, ({s: (c, False) for s, (c, _) in pieces.items()}, matrix, logs))
            if named is None:
                return {}
    except urllib.error.HTTPError as e:
        if e.code in (404, 410):
            return {}
        raise
    out = {}
    for r in recs:
        for p, s in r["states"].items():
            s = "none" if r["finds"] or p in named else s
            out[p] = min(out.get(p, s), s, key=pg.WORST.index)
    if lane != "ios":  # a part the runner put first by itself (the A..R chain) is in no list, but its red counts
        for log in (v for k, v in logs.items() if isinstance(v, str) and not k.startswith("@")):
            for m in pg.UPART_RED.finditer(log):
                p = (m.group(1) or m.group(2)).lower()
                if p in CHAIN:
                    out[p] = "red"
    return out


def small_try(run, runs, whole, read=states_of):
    """(inputs of one more try of only the red parts of this red landing run, "") or (None, why). qa_label.cloud_retry
    asks it: GitHub's own re-run starts the whole group again (over 2 hours) for one red part.
    runs: the branch's newest runs; whole: every part of the branch's whole round. "second" = its red parts already had
    their second try in this push; "" = it cannot say, so the caller does what it did before."""
    key, title = key_of(run), KEY_END.sub("", run.get("display_title") or "")
    if not key or not title.startswith("Device QA ("):
        return None, ""
    lane = pg.partial_kind(title) or pg.run_kind(title)
    if not lane:
        return None, ""
    parts = {p.lower() for p in pg.partial_parts(title)} - {NO_AFFECTED} or set(whole)
    # an earlier red run of this push: this run is the second try. A later run of it: the second try was started
    if any(r.get("id") != run.get("id") and key_of(r) == key and covers(r, lane, parts)
           and (r.get("conclusion") in pg.RED_END or (r.get("created_at") or "") > (run.get("created_at") or ""))
           for r in runs):
        return None, "second"
    states = read(run, lane, sorted(parts))
    if not states:
        return None, ""
    red = sorted(p for p in parts | set(states) if states.get(p) not in pg.GOOD)
    if not red or len(red) > MANY_AGAIN:
        return None, ""
    return {"only": ",".join([*red, NO_AFFECTED]), "api": "34", "profile": lane, "key": key}, ""


def judge(item, runs, key, whole, same, changed, read, newest):
    """PURE. One item: {"result", "run", "kept": {part: run id}, "again": {part: why}, "item"}.
    runs: the branch's runs of its workflow; same(run): an older push with the same app; changed(run): touched()
    between that run and the new head; read(run): {part: state}, None = not
    readable now; newest(runs): (pass|wait|fail|retry|cancelled, run) for runs of THIS push (land.runs_result).
    A part that an old red run shows red or unproven and that the item does not name (it ran beside the named ones)
    joins the list: else its red would be lost, as the repair run carries noaffected.
    A red run of THIS push is read part by part too, once a later run of this push tries its red parts (small_try)."""
    lane, parts = lane_of(item), item_parts(item, whole)
    order = sorted(runs, key=lambda r: r.get("created_at") or "", reverse=True)
    cur = [(r, set(parts) if r.get("display_title") == item["title"] else covers(r, lane, parts)) for r in order
           if key_of(r) == key or r.get("display_title") == item["title"]]
    old = [r for r in order if key_of(r) not in (key, None)]
    got, kept, again, diff, seen, beside, named = {}, {}, {}, {}, {}, {}, list(parts)
    parts = list(parts)

    def state_in(r, p):
        """The part's state in a finished run; False = not readable now."""
        rid = r["id"]
        if rid not in seen:
            seen[rid] = read(r)
            if lane in ("default", "owner"):
                more = sorted(q for q, s in (seen[rid] or {}).items() if s not in pg.GOOD and q not in parts)
                beside.update({q: f"not green beside the others in run {rid}" for q in more})
                parts.extend(more)
        return False if seen[rid] is None else seen[rid].get(p)

    def tried_again(r):
        return lane in ("default", "owner") and any(
            c and (q.get("created_at") or "") > (r.get("created_at") or "") for q, c in cur)

    for p in parts:  # it grows while it is read
        mine = [r for r, c in cur if p in c or p not in named and covers(r, lane, [p])]
        if mine:
            got[p] = newest(mine)
            r = got[p][1]
            if got[p][0] == "retry":
                again[p] = f"run {r['id']} was cancelled"
            elif got[p][0] == "fail" and tried_again(r):
                s = state_in(r, p)
                if s is False:
                    got[p] = ("wait", r)
                elif s in pg.GOOD:
                    got[p], kept[p] = ("pass", r), r["id"]
            continue
        r = next((r for r in old if covers(r, lane, [p]) and same(r)), None)
        if r is None:
            got[p], again[p] = ("missing", None), beside.get(p, "no result yet")
            continue
        rid = r["id"]
        if rid not in diff:
            diff[rid] = changed(r)
        hit, why = diff[rid]
        if hit is None:
            got[p], again[p] = ("missing", None), why
        elif p in hit:
            got[p], again[p] = ("missing", None), "its flow changed"
        elif r.get("status") != "completed":
            got[p] = ("wait", r)
        else:
            s = state_in(r, p)
            if s is False:
                got[p] = ("wait", r)
            elif s in pg.GOOD:
                got[p], kept[p] = ("pass", r), rid
            else:
                got[p] = ("missing", None)
                again[p] = f"red in run {rid}" if s == "red" else f"no finished result in run {rid}"
    if lane == "ios":
        again = with_needs(parts, again)
    for p in again:
        kept.pop(p, None)
    if len(again) > MANY_AGAIN and lane in ("default", "owner"):
        parts, kept = named, {}
        again = {p: again.get(p, "more than %d parts run again" % MANY_AGAIN) for p in parts}
    rs = [got[p] for p in parts]
    pick = next((x for x in rs if x[0] == "fail"), None)
    if pick is None and again:
        pick = next((x for x in rs if x[0] == "retry"), ("missing", None))
    pick = pick or next((x for w in ("wait", "cancelled", "pass") for x in rs if x[0] == w), ("missing", None))
    return {"result": pick[0], "run": pick[1], "kept": kept, "again": again,
            "item": narrowed(item, parts, again, lane, key)}


def with_needs(parts, again):
    """PURE. The iPhone names that ios.yml wants beside a name that runs again (flows_to_check.ios_list's rules)."""
    import flows_to_check as ftc
    out = dict(again)
    for n in again:
        need = ftc.IOS_NEEDS.get(n)
        if need in parts:
            out.setdefault(need, f"{n} needs it")
    if {"ios-r862-help", "ios-gate-qr"} <= set(out) and "ios-share-r858" in parts:
        out.setdefault("ios-share-r858", "ios-r862-help needs it")
    return out


def narrowed(item, parts, again, lane, key):
    """PURE. The run to start: the item itself when all its parts run again (or none), else the same run with only=."""
    if not again or set(parts) <= set(again) or lane == "journeys":
        return item
    names = [p for p in parts if p in again]
    if lane == "ios":
        only = ",".join(names)
        title = f"iPhone trial only={only} [land {key}]"
    else:
        only = ",".join(names + [NO_AFFECTED])
        title = f"Device QA (partial {only}, api 34, profile {lane}) [land {key}]"
    return {**item, "inputs": {**item["inputs"], "only": only}, "title": title}


def _names(ps):
    ps = list(ps)
    return ", ".join(ps[:12]) + (f" and {len(ps) - 12} more" if len(ps) > 12 else "")


def kept_line(judged):
    """PURE. One line: what was kept (parts, run) and what runs again (part, why); '' when nothing was kept."""
    keep, again = [], []
    for iid, j in judged.items():
        by = {}
        for p, rid in j["kept"].items():
            by.setdefault(rid, []).append(p)
        keep += [f"{iid} {len(ps)} ({_names(ps)}; run {rid})" for rid, ps in by.items()]
        why = {}
        for p, w in j["again"].items():
            why.setdefault(w, []).append(p)
        again += [f"{iid} {_names(ps)} ({w})" for w, ps in why.items()]
    return f"kept: {'; '.join(keep)}. Runs again: {'; '.join(again) or 'nothing'}" if keep else ""
