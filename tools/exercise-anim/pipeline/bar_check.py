"""Numbers for a recipe whose BAR leads the hands ("lead": true), on EVERY frame (25 Dec 2026, barbell bench press, lat pulldown).

blender -b --addons bl_ext.user_default.mpfb --python bar_check.py -- <spec> [--closeups=<out dir>] [--res=480]
Hands and fingers on the bar, bar path, bar to chest and head, plates and bar to body and rack, back / hips / head on the
pad, feet, elbow, wrist, forearm, twist, loop seam. Ends with one CHECK line per rule: PASS or FAIL.
Recipe field "check": {"touch": "end"} = the pose in which the bar must touch the chest.
A bar the body carries (bar field "carry", squat) has its own rules: on the back, over the foot, soles, depth, body against itself.
Raises and presses (recipe "check": {"move": "lateral" | "front" | "press"}) are measured like a curl and judged by shoulder_checks.
The hip hinge ("move": one of HINGES in bar_gaps.py) is measured like a curl plus trunk, knees and bar line, and judged by hinge_checks.
A handle on a cable ("move": one of CABLES, pushdown and seated row) is judged by cable_checks: handle, cable, plates, seat and foot plate too.
A leg machine ("move": one of LEGS, leg press and leg extension) is judged by legs_checks: soles or shins on the moving part, back, hips and head on the pads, knees, machine.
A press or fly on a bench ("move": one of BENCHES) is measured like a curl plus the bench and the trunk's own frame, and judged by bench_checks.
A pull-up ("move": one of PULLS) is judged by pull_checks: the bar stands still, the body goes up; chin over the bar, frame, belt plate.
A curl (pose "lever" has a "pivot"; a bar or one dumbbell per hand) has its own rules too: curl_frame, curl_checks in bar_gaps.py."""
import sys, os, json, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
a = sys.argv[sys.argv.index("--") + 1:]
spec = json.load(open(a[0], encoding="utf-8"))
for k_, v_ in {"FA_LIT": ",".join(spec.get("primary", []) + spec.get("secondary", [])), **({"FA_STYLE": spec["style"]} if spec.get("style") else {}), **spec.get("env", {})}.items():   # before the look is loaded
    os.environ.setdefault(k_, v_ if isinstance(v_, str) else json.dumps(v_))
import bpy
import numpy as np
from mathutils import Vector
from forgeanim import character, look, rig as R, animate as A, report as REP, bar_gaps as BG

opt = {x.split("=", 1)[0]: x.split("=", 1)[1] for x in a[1:] if "=" in x}
ch = character.build_character(); rig = ch["rig"]; body = ch["body"]; ctl = R.setup(rig)
clip = A.Clip(spec, ch, ctl); clip.build_props(); clip.highlight(); n = clip.bake()
sc = bpy.context.scene; W = lambda b: R.world_head(rig, b); bar = clip.lever
code, side = REP._labels(body, rig); C = {k: i for i, k in enumerate(REP.PARTS)}

names = {g.index: g.name for g in body.vertex_groups}; bones = {b.name for b in rig.data.bones}
top = [max([(g.weight, names[g.group]) for g in v.groups if names[g.group] in bones], default=(0, ""))[1] if code[v.index] >= 0 else "" for v in body.data.vertices]
sw = lambda *p: np.array([t.startswith(p) for t in top])
part = {"hand": sw("wrist", "finger", "metacarpal"), "arm": sw("upperarm", "lowerarm"), "leg": sw("upperleg", "lowerleg", "foot", "toe"),
        "head": sw("head", "neck", "jaw", "eye", "tongue", "oris", "risorius", "levator", "orbic", "tempor", "special")}
part["trunk"] = (code >= 0) & ~part["hand"] & ~part["arm"] & ~part["leg"] & ~part["head"]
fingers = {}
for i, t in enumerate(top):
    if t.startswith("finger"):
        fingers.setdefault(t[6] + t[-1], []).append(i)
for p in spec["props"].values():   # two hands on one trap bar
    if p.get("follow"):
        BG.TRAP.update(gap=p["handle_gap"])

CABLE = spec.get("check", {}).get("move") in BG.CABLES; CLOSE = spec.get("check", {}).get("move") in BG.DOWNS; LAT = (bar["type"] == "lat_bar" or CLOSE) and not CABLE; things = []; lifted = None; cable = None   # a pulldown: seat, thigh pad, cable and rising plates have their own rules
CARRY = "carry" in bar; MOVE = spec.get("check", {}).get("move"); HINGE = MOVE in BG.HINGES; LEGS = MOVE in BG.LEGS; PULL = MOVE in BG.PULLS; BENCH = MOVE in BG.BENCHES; PUSH = MOVE in BG.PUSHES; THRUST = MOVE in BG.THRUSTS; PULLEY = MOVE in BG.PULLEYS; plates = {}; ropes = {}; machine = []; CURL = PULLEY or THRUST or PUSH or PULL or HINGE or CABLE or LEGS or BENCH or any("pivot" in p.get("lever", {}) for p in spec["poses"].values()); FREE = bar["type"] == "free"; CUP = "cup" in bar; DB = bar["type"] in ("dumbbell", "stirrup") or FREE or CUP; objs = iter(getattr(clip, "machine_objs", [])); pads = []; solids = []   # same order as build_machine
STAND = BENCH and BG.BENCHES[MOVE].get("stand")   # a bench move done on the feet (27 Dec 2026): every rule about a pad falls away
if BENCH and BG.BENCHES[MOVE].get("floor") or STAND:   # no bench: the floor itself is what the back lies on
    F_ = np.eye(4); F_[2, 3] = -.05; machine.append(("floor", "pad", F_, [4., 4., .1]))
HANGING = PULL or BENCH and BG.BENCHES[MOVE].get("rolls")   # a decline bench: the feet are off the floor
ONE = bool(BG.BENTS.get(MOVE, {}).get("one"));   # one knee and one flat hand on a bench, see kneel_frame
SEATED = spec.get("check", {}).get("seated"); posts = []   # posts = what the resting hand holds, see post_frame
for i, pt in enumerate(spec.get("machine", {}).get("parts", [])):
    for s in (("L", "R") if pt.get("mirror") else ("L",)):
        ob = next(objs)
        if LEGS or PULL:
            machine.append((pt.get("name", f"{i}{s}"), pt.get("role", ""), pt["shape"], ob, pt["size"])); continue
        if PULLEY:   # one or two cables, each with its own plates
            if pt.get("role") == "plate":
                plates.setdefault(pt["at"]["counter"], (ob, pt["at"]["rest"][2]))
            elif pt.get("role") == "cable":
                ropes[pt["a"]["prop"][:-4]] = pt
            elif pt["shape"] != "rod":
                things.append((pt.get("name", f"{i}{s}"), pt.get("role", ""), pt["shape"], np.array(ob.matrix_world), pt["size"]))
            continue
        if LAT or CABLE:
            if pt.get("role") == "plate":
                lifted = lifted or (ob, pt["at"]["rest"][2])
            elif pt.get("role") == "cable":
                cable = pt
            elif pt["shape"] != "rod":
                things.append((pt.get("name", f"{i}{s}"), pt.get("role", ""), pt["shape"], np.array(ob.matrix_world), pt["size"]))
            continue
        if BENCH and pt["shape"] == "cyl" and pt.get("role"):   # the rolls that hold the legs on a decline bench
            machine.append((pt.get("name", f"{i}{s}"), pt["role"], np.array(ob.matrix_world), pt["size"]))
        if pt.get("role") in ("post", "post base"):
            posts.append((pt["role"], pt["shape"], np.array(ob.matrix_world), pt["size"]))
        if pt["shape"] != "box":
            continue
        M = np.array(ob.matrix_world); pt.get("name", "").startswith("smith ") or solids.append((f"{i}{s}", M, pt["size"]))   # the Smith frame is no bench: no foot stands on it
        if BENCH or SEATED or ONE or PUSH or THRUST:
            machine.append((pt.get("name", f"{i}{s}"), pt.get("role", ""), M, pt["size"]))
        if pt.get("role") == "pad":
            pads.append((M, pt["size"]))
fps, keys, _ = clip.timeline(); at = {k[1]: min(n - 1, int(round(k[0] * fps))) for k in keys}
hair = ch.get("hair"); deg = math.degrees
if CARRY or CURL or CLOSE:   # PUSH too
    rest = np.array([tuple(p) for p in character.rest_positions(body)])
    FACES = np.array([tuple(p.vertices) for p in body.data.polygons if len(p.vertices) == 4]); FOOT = np.where(sw("foot", "toe") & (rest[:, 0] > 0))[0]
CHIN = BG.chin_point(rest, part["head"]) if PULL else None
SQUAT = MOVE in BG.SQUATS; GOB = bar["type"] == "goblet"   # the weight in front: goblet and front squat
if CARRY or HINGE or LEGS:
    FOLDS = BG.folds(rest, FACES, top)
if CURL or SQUAT or CLOSE:
    OWN = {s: (part["arm"] | part["hand"]) & ((rest[:, 0] > 0) == (s == "L")) for s in R.SIDES}
    SETS = {s: BG.arm_sets(rest, FACES, top, s) for s in R.SIDES}; HF = {s: {k: v for k, v in fingers.items() if k.endswith(s)} for s in R.SIDES}


def grip(s):
    """where the hand must be on THIS frame. A dumbbell itself moves; clip.lever_grip only knows the last frame that was baked (25 Dec 2026)"""
    if ROPE:
        return clip.lever_ob.matrix_world.translation + Vector((bar["grip_x"] * (1 if s == "L" else -1), 0, 0))
    if ONE and s == "R":   # it never moves
        return Vector(clip.hand_goal["R"])
    if CUP:   # the palm under the plate, from the dumbbell as it stands on this frame (its X is up along the handle)
        x, y, z = bar["hold"]; return clip.lever_ob.matrix_world @ Vector((z, x if s == "L" else -x, y))
    if not DB:
        return clip.lever_grip(s)
    return clip.hand_obs[s].matrix_world.translation.copy() if s in clip.hand_obs else (rig.matrix_world @ rig.pose.bones[f"wrist.{s}"].matrix @ clip.G[s]).translation


def pulleys():
    """the handles of this frame as they stand in the scene, see BG.pulley_frame"""
    o = []
    for name, (ob, z) in plates.items():
        if ROPE:
            at_ = np.array(clip.lever_ob.matrix_world.translation); h = {"sides": "LR", "parts": [(at_ + p, at_ + q, r_, g) for p, q, r_, g in bar["parts"]], "eye": at_ + bar["eye"], "at": at_, "dir": bar["dir"], "wheel": bar["wheel"]}
        else:
            h = clip.stirrup_seen(name)
        o.append({**h, "wheel": ropes[name]["b"], "cable": ropes[name]["size"][0], "rise": ob.matrix_world.translation.z - z})
    return o


def standing():
    """the whole leg machine as it stands on this frame; a rod counts as a cylinder of its own length"""
    o = []
    for nm, role, shape, ob, size in machine:
        M = np.array(ob.matrix_world); k = np.linalg.norm(M[:3, :3], axis=0); M[:3, :3] /= k; o.append((nm, role, "cyl", M, (size[0], float(k[1]))) if shape == "rod" else (nm, role, shape, M, size))
    return o


def foot_turn():
    """the left foot's angles in the recipe's words on this frame"""
    return [deg(v) for v in (ctl["foot.L"].matrix_world.to_quaternion() @ clip.foot_rest["L"].inverted()).to_matrix().to_euler("XYZ")]


def twist(s):
    pb = rig.pose.bones[f"upperarm01.{s}"]
    q = ((pb.parent.bone.matrix_local.inverted() @ pb.bone.matrix_local).inverted() @ (pb.parent.matrix.inverted() @ pb.matrix)).to_quaternion()
    return (deg(2 * math.atan2(q.y, q.w)) + 180) % 360 - 180


EZ = bar["type"] == "ez_curl"; ROPE = bar["type"] == "rope"; OTHER = spec.get("check", {}).get("other_hand"); rows = []; first = last = before = None; jump = 0.
for f in range(n):
    sc.frame_set(f); R.update(); P = REP.posed_positions(body); M = clip.lever_ob.matrix_world; c = M.translation
    if ROPE:   # its shape changes from frame to frame
        bar = clip.rope_seen()
    if EZ:   # it turns with the forearms
        bar = {**clip.ez_now, "lie": [M[1][1], M[2][1]]}   # as it STANDS on this frame: ez_now keeps the last posed one (27 Dec 2026: a false 35 degrees at the top)
    if first is None:
        first = P; root = W("root"); sh = (W("upperarm01.L") + W("upperarm01.R")) / 2; near = lambda q, d: np.linalg.norm(P[:, 1:] - np.array(q)[1:], axis=1) < d
        part["hips"] = part["trunk"] & near(root, .11) & (np.abs(P[:, 0]) < .14); part["back"] = part["trunk"] & near(sh, .24)
    if LAT:
        g_ = {**BG.lat_frame(P, part, fingers, c, bar, cable["a"]["loc"][2], cable["b"], cable["size"][0], things), "rise": lifted[0].matrix_world.translation.z - lifted[1]}
        if CLOSE:   # close handle: arms, elbows and hands too
            g_.update(BG.close_frame(P, FACES, part, SETS, {s: tuple(np.array(v) for v in (W(f"upperarm01.{s}"), W(f"lowerarm01.{s}"), W(f"wrist.{s}"), grip(s))) for s in R.SIDES}, bar, c))
    elif CURL:
        J = {s: tuple(np.array(v) for v in (W(f"upperarm01.{s}"), W(f"lowerarm01.{s}"), W(f"wrist.{s}"), grip(s))) for s in R.SIDES}
        WM = {s: np.array(o.matrix_world) for s, o in clip.hand_obs.items()} if DB else None
        g_ = BG.push_frame(P, FACES, rest, top, SETS, J, {"hip": W("upperleg01.L"), "knee": W("lowerleg01.L"), "ankle": W("foot.L"), "low": W("spine05"), "neck": W("neck01"), "head": W("head")}, machine, MOVE) if PUSH else \
            {} if THRUST and FREE else \
            BG.pulley_frame(P, FACES, part, HF, FOOT, W("foot.L"), spec["defaults"]["feet"]["L"]["rot"][2], SETS, J, pulleys(), things, (W("spine05"), W("neck01")), OWN, np.where(sw("foot", "toe") & (rest[:, 0] < 0))[0]) if PULLEY else \
            BG.pull_frame(P, FACES, part, fingers, FOOT, CHIN, SETS, J, bar, c, standing(), (W("spine05"), W("neck01")), W("root"), (W("lowerleg01.L"), W("foot.L"))) if PULL else \
            BG.cable_frame(P, FACES, part, fingers, FOOT, W("foot.L"), spec["defaults"]["feet"]["L"]["rot"][2], SETS, J, bar, c, cable["b"], cable["size"][0], things, (W("spine05"), W("neck01")), (W("upperleg01.L"), W("lowerleg01.L"))) if CABLE else \
            BG.legs_frame(P, FACES, part, fingers, FOOT, W("foot.L"), foot_turn(), SETS, J, bar, c, standing(), (W("spine05"), W("neck01")), (W("upperleg01.L"), W("lowerleg01.L")), FOLDS) if LEGS else \
            BG.bench_frame(P, FACES, part, HF if DB else fingers, FOOT, W("foot.L"), spec["defaults"]["feet"]["L"]["rot"][2], SETS, J, (W("spine05"), W("neck01")), machine, bar=None if DB else bar, c=c, weights=WM) if BENCH else \
            BG.curl_frame(P, FACES, part, HF if DB else fingers, FOOT, W("foot.L"), spec["defaults"]["feet"]["L"]["rot"][2], SETS, J, bar=None if DB else bar, c=c, weights=WM)
        if spec.get("check", {}).get("curl") == "wrist": g_.update(BG.wrist_frame(P, FACES, part, J))
        if CUP:   # open hands under a plate: each finger to the whole dumbbell, not to its handle; the thumb lies beside the handle
            v_ = {k: float(BG.weight(P[i], WM["L"]).min()) for k, i in fingers.items()}; g_["finger_gap"] = max(x for k, x in v_.items() if k[0] != "1"); g_["finger_in"] = -min(v_.values()); g_["plate_body"] = min(g_["plate_body"], min(v_.values()))
        if THRUST:   # hip lifts, face up (26 Dec 2026)
            g_.update(BG.thrust_frame(P, FACES, rest, np.where(code >= 0, top, ""), {"L": SETS["L"]}, J, {**{k + e: W(b + s) for k, b in (("hip", "upperleg01"), ("knee", "lowerleg01"), ("ankle", "foot")) for e, s in (("", ".L"), ("_R", ".R"))}, "low": W("spine05"), "neck": W("neck01"), "head": W("head")}, machine, MOVE, spec["check"].get("db") if FREE else bar, c))
            for nm_ in ("shoes", "hair"):
                if ch.get(nm_) is not None and f % 3 == 0:
                    ev = ch[nm_].evaluated_get(bpy.context.evaluated_depsgraph_get()); me = ev.to_mesh(); H = np.array([tuple(ev.matrix_world @ v.co) for v in me.vertices]); ev.to_mesh_clear(); bed = next(((M_, s_) for _, role, M_, s_ in machine if role == "seat"), None)
                    g_["shoe" if nm_ == "shoes" else "hair"] = float(H[H[:, 0] > 0][:, 2].min()) if nm_ == "shoes" else float(H[:, 2].min() if bed is None else BG.box(H, *bed).min())
        if SEATED:
            g_.update(BG.seat_frame(P, part, machine, WM.values() if DB else [], None if DB else (c, bar)))
        if posts:
            own = part["hand"] & (rest[:, 0] < 0); g_.update(BG.post_frame(P, posts, own, HF["R"], (code >= 0) & ~own, WM.values()))
        if OTHER:   # the empty right hand of a one-arm curl
            g_.update(BG.free_hands(P, FACES, rest, top, (-1,)))
        if PULLEY and ROPE:
            g_.update(BG.rope_shape(bar))
        if CABLE:
            g_["rise"] = lifted[0].matrix_world.translation.z - lifted[1]
        if HINGE:
            g_.update(BG.carry_frame(P, FACES, FOOT, FOLDS, c, W("upperleg01.L"), W("lowerleg01.L"), W("foot.L"), spec["defaults"]["feet"]["L"]["rot"][2]))
            g_.update(BG.hinge_frame(c, J, W("spine05"), W("neck01"), W("upperleg01.L"), bar, W("lowerleg01.L"), W("foot.L"), spec["defaults"]["feet"]["L"]["rot"][2], (WM or {}).get("L"))); g_["arm_leg"] = BG.arm_leg(P, FACES, part["arm"] | part["hand"], part["leg"]); g_["knee_bend"] = deg((W("lowerleg01.L") - W("upperleg01.L")).angle(W("foot.L") - W("lowerleg01.L")))
            g_.update(BG.back_line([W(q) for q in BG.SPINE], [tuple(rig.matrix_world @ rig.data.bones[q].head_local) for q in BG.SPINE], W("upperarm01.L")))
        if ONE:
            g_.update(BG.kneel_frame(P, part, rest, top, machine, J, (W("upperleg01.L"), W("upperleg01.R"), W("lowerleg01.R")), WM.values()))
            if ch.get("shoes") is not None and f % 3 == 0:   # the kneeling foot's shoe
                ev = ch["shoes"].evaluated_get(bpy.context.evaluated_depsgraph_get()); me = ev.to_mesh(); H = np.array([tuple(ev.matrix_world @ v.co) for v in me.vertices]); ev.to_mesh_clear(); H = H[H[:, 2] > .25]; g_["shoe_pad"] = min(float(BG.box(H, M_, s_).min()) for _, _, M_, s_ in machine)
        if PUSH and ch.get("shoes") is not None and f % 3 == 0:   # the shoe itself: it bends at the toes
            ev = ch["shoes"].evaluated_get(bpy.context.evaluated_depsgraph_get()); me = ev.to_mesh(); H = np.array([tuple(ev.matrix_world @ v.co) for v in me.vertices]); ev.to_mesh_clear(); g_["shoe"] = float(H[:, 2].min()) - (max(M_[2][3] + s_[2] / 2 for _, role, M_, s_ in machine if role == "seat") if BG.PUSHES[MOVE].get("feet") else 0.)
        if BG.LIFTS.get(MOVE, {}).get("rest"):
            g_.update(BG.rest_frame(P, c, bar, code >= 0, part["hand"], solids))
        if MOVE in BG.FREE:
            g_.update(BG.free_hands(P, FACES, rest, top))
        if MOVE in BG.CALVES:   # calf raise on a block: the feet turn about the ball
            sh_ = None
            if ch.get("shoes") is not None and f % 3 == 0:
                ev = ch["shoes"].evaluated_get(bpy.context.evaluated_depsgraph_get()); me = ev.to_mesh(); H = np.array([tuple(ev.matrix_world @ v.co) for v in me.vertices]); ev.to_mesh_clear(); sh_ = {"L": H[H[:, 0] > 0], "R": H[H[:, 0] < 0]}
            g_.update(BG.calf_frame(P, FACES, rest, code >= 0, FOOT, *(BG.FLOOR if BG.CALVES[MOVE].get("floor") else solids[0][1:]), [tuple(W(b)) for b in ("upperarm01.L", "upperleg01.L", "lowerleg01.L", "foot.L")], c[1], MOVE, spec["defaults"]["feet"]["L"]["rot"][2], sh_))
            if BG.CALVES[MOVE].get("wall"):
                g_.update(BG.wall_frame(P, rest, np.where(code >= 0, top, ""), solids[1][1:], solids[0][1:], J["R"]))
        if MOVE in BG.SPLITS:
            LG = {s: part["leg"] & ((rest[:, 0] > 0) == (s == "L")) for s in R.SIDES}; FO = {s: np.where(sw("foot", "toe") & LG[s])[0] for s in R.SIDES}
            e_ = (ctl["foot.R"].matrix_world.to_quaternion() @ clip.foot_rest["R"].inverted()).to_matrix().to_euler("XYZ"); g_.update(BG.split_frame(P, FACES, part, LG, FO, {s: tuple(np.array(W(f"{b}.{s}")) for b in ("upperleg01", "lowerleg01", "foot")) for s in R.SIDES}, (0, deg(e_.z), (deg(e_.x) + 90) % 360 - 90), WM or {}, [t[1:] for t in solids]))
            if ch.get("shoes") is not None and f % 3 == 0:   # the back shoe on its own
                ev = ch["shoes"].evaluated_get(bpy.context.evaluated_depsgraph_get()); me = ev.to_mesh(); H = np.array([tuple(ev.matrix_world @ v.co) for v in me.vertices]); ev.to_mesh_clear(); g_["shoe_L"] = float(H[H[:, 0] > 0][:, 2].min()); H = H[H[:, 0] < 0]; g_["shoe_R"] = min(float(BG.box(H, *t[1:]).min()) for t in solids) if solids else float(H[:, 2].min())
        if before is not None:   # how much the step of a skin point changes: a pop shows here
            jump = max(jump, float(np.linalg.norm(P - 2 * last + before, axis=1)[code >= 0].max()))
        before = last if last is not None else None
        if ch.get("shorts") is not None and f % 3 == 0:   # the cloth itself, not the skin under it
            ev = ch["shorts"].evaluated_get(bpy.context.evaluated_depsgraph_get()); me = ev.to_mesh(); H = np.array([tuple(ev.matrix_world @ v.co) for v in me.vertices]); ev.to_mesh_clear()
            if THRUST:
                g_["cloth_low"] = float(H[:, 2].min()); g_.update({"cloth_bench": float(BG.box(H, M_, s_).min()) for _, role, M_, s_ in machine if role == "seat"})
            if PUSH:
                g_["cloth_low"] = float(H[:, 2].min()); g_.update(BG.push_mat(H, machine))
            g_["cloth"] = 9. if FREE else float(BG.pulley_gap(H, pulleys()).min()) if PULLEY else float(min(BG.weight(H, m).min() for m in WM.values())) if DB else float(BG.handle_gap(H, c, bar).min() if CABLE or LEGS or EZ or PULL else BG.shaft(H, c, bar.get("shaft_r", .014)).min())
    else:
        g_ = BG.goblet_frame(P, part, fingers, np.array(M)) if GOB else BG.frame(P, part, fingers, c, bar, pads, solids)
        if SQUAT:
            N_ = BG.normals(P, FACES); g_.update({k: min(BG.small_gap(P, N_, *v[k]) for v in SETS.values()) for k in ("arm_trunk", "fore_upper")}); g_["arm_leg"] = BG.arm_leg(P, FACES, part["arm"] | part["hand"], part["leg"]); g_["lean"] = BG.trunk_lean(W("spine05"), W("neck01"))
            if before is not None:
                jump = max(jump, float(np.linalg.norm(P - 2 * last + before, axis=1)[code >= 0].max()))
            before = last if last is not None else None
        if CARRY:
            g_.update(BG.carry_frame(P, FACES, FOOT, FOLDS, c, W("upperleg01.L"), W("lowerleg01.L"), W("foot.L"), spec["defaults"]["feet"]["L"]["rot"][2]))
        if SQUAT and BG.SQUATS[MOVE].get("back"):
            g_.update(toe=foot_turn()[2], stance=(W("foot.L") - W("foot.R")).length, shin=deg((W("lowerleg01.L") - W("foot.L")).angle(Vector((0, 0, 1)))))
            if "seat" in BG.SQUATS[MOVE]:
                g_.update(BG.box_seat(P, rest, part["trunk"], part["leg"], *solids[0][1:], .988 - float(spec["env"].get("FA_HEM", .25))))
    r = {"f": f, **g_, "bar": [round(v, 4) for v in c], "level": round(deg(M.to_3x3().col[0].angle(Vector((1, 0, 0)))), 2)}
    for s in R.SIDES:
        real = rig.matrix_world @ rig.pose.bones[f"wrist.{s}"].matrix @ clip.G[s]; ax = real.to_3x3().col[0]
        S, E, Wr = W(f"upperarm01.{s}"), W(f"lowerarm01.{s}"), W(f"wrist.{s}"); fo = (Wr - E).normalized()
        r["hand_" + s] = (real.translation - grip(s)).length; r["axis_" + s] = deg(min(ax.angle(Vector((1, 0, 0))), ax.angle(Vector((-1, 0, 0)))))
        if CABLE or LEGS or EZ or PULL or PULLEY and ROPE:
            gl = Vector(BG.arc.grip_line(bar, s)); r["axis_" + s] = deg(min(ax.angle(gl), ax.angle(-gl)))
        if DB:   # a dumbbell's handle turns with the hand
            hx = clip.hand_obs[s].matrix_world.to_3x3().col[0] if s in clip.hand_obs else ax; r["axis_" + s] = deg(min(ax.angle(hx), ax.angle(-hx)))
        if CUP:
            x, y, z = bar["cup"]["axis"]; gl = M.to_3x3() @ Vector((z, x if s == "L" else -x, y)); r["axis_" + s] = deg(min(ax.angle(gl), ax.angle(-gl)))
        elif GOB:   # the line across the open hand, as the recipe gives it in the trunk's frame
            gl = A.torso_frame(rig).to_3x3() @ Vector(spec["defaults"]["hands"]["L"]["axis"]); gl.x *= 1 if s == "L" else -1; r["axis_" + s] = deg(min(ax.angle(gl), ax.angle(-gl)))
        r["elbow_" + s] = deg((E - S).angle(Wr - E)); r["wrist_" + s] = deg(clip._wrist_off_rest(s)); r["fore_" + s] = deg(math.acos(min(1, abs(fo.z))))
        r["side_" + s] = deg((E - S).angle(-A.torso_frame(rig).to_3x3().col[2])); r["twist_" + s] = twist(s); r["ankle_" + s] = [round(v, 4) for v in (W(f"foot.{s}") if not (LEGS or PULL) else W(f"foot.{s}") - ctl[f"foot.{s}"].matrix_world.translation)]   # a leg machine: how far the foot misses its moving place
    if hair is not None and pads and f in at.values():
        ev = hair.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = ev.to_mesh(); H = np.array([tuple(ev.matrix_world @ v.co) for v in me.vertices]); ev.to_mesh_clear()
        r["hair_pad"] = float(BG.box(H, *pads[0]).min())
    if ch.get("shoes") is not None and MOVE not in BG.EXTENSIONS and not HANGING and f in at.values():
        ev = ch["shoes"].evaluated_get(bpy.context.evaluated_depsgraph_get()); me = ev.to_mesh(); H = np.array([tuple(ev.matrix_world @ v.co) for v in me.vertices]); on = BG.foot_gap(H, standing() if LEGS else things); r["sole"] = float((H[:, 2] if on is None else on).min()); ev.to_mesh_clear()
    rows.append(r); last = P
for r in rows:
    if r["f"] % 9 == 0 or r["f"] in at.values():
        print("NUM", json.dumps({k: round(v, 4) if isinstance(v, float) else v for k, v in r.items()}))

curl_at = {k: next(int(round(q[0] * fps)) for q in keys if q[1] == k) for k in at}   # the first time a pose is reached
NAN = float("nan")   # nothing measured = the check fails (a free hand has no "finger_gap"; its four handle checks are taken out below)
mx = lambda k: max((r[k] for r in rows if k in r), default=NAN); mn = lambda k: min((r[k] for r in rows if k in r), default=NAN); both = lambda k: max(mx(k + "_L"), mx(k + "_R"))
step = lambda k: max(abs(x[k] - y[k]) for x, y in zip(rows, rows[1:]))
B = np.array([r["bar"] for r in rows]); lo, hi = B[at["start"] if not CURL else 0], B[at["end"]]; u = (hi - lo) / max(1e-9, np.linalg.norm(hi - lo))
off = float(np.linalg.norm((B - lo) - ((B - lo) @ u)[:, None] * u, axis=1).max())
drift = max(abs(r["ankle_" + s][i] - rows[0]["ankle_" + s][i]) for r in rows for s in ("L" if THRUST and BG.THRUSTS[MOVE].get("one") else R.SIDES if MOVE not in BG.SPLITS else "" if BG.SPLITS[MOVE].get("step") == "L" else "L") for i in range(3)) if BG.SPLITS.get(MOVE, {}).get("step") != "L" and MOVE not in BG.CALVES and not PUSH else 0.   # a split stance: the back heel moves about the ball of its foot
seam = float(np.linalg.norm(last - first, axis=1)[code >= 0].max()); t = spec.get("check", {}).get("touch", "end"); touch = rows[at[t]].get("bar_trunk", NAN)
CHECKS = [("hands on the bar, worst (m)", both("hand"), both("hand") < .004), ("grip line off the bar, worst (deg)", both("axis"), both("axis") < 3),
          ("fingers and thumb off the bar, worst (m)", mx("finger_gap"), mx("finger_gap") < .002), ("skin inside the bar, worst (m)", mx("finger_in"), mx("finger_in") < .004),
          ("bar off level, worst (deg)", mx("level"), mx("level") < .1), ("bar path off its straight line (m)", off, off < .002)]
if LAT:
    CHECKS += BG.lat_checks(rows, at["start"], at["end"]) + (BG.close_checks(rows, at["start"], at["end"], MOVE) if CLOSE else [])
elif SQUAT:
    tm = {p1: round(t1 - t0, 3) for (t0, p0, *_), (t1, p1, *_) in zip(keys, keys[1:]) if p0 != p1}
    CHECKS = [CHECKS[i] for i in ((0, 1, 2, 3, 5) if GOB else range(6))] + BG.squat_checks(rows, 0, curl_at["end"], jump, tm["start"], tm["end"], MOVE)
elif CARRY:
    CHECKS += BG.carry_checks(rows, at["start"], at["end"])
elif CURL:
    tm = {}
    for (t0, p0, *_), (t1, p1, *_) in zip(keys, keys[1:]):
        if p0 != p1:
            tm[p1] = round(tm.get(p1, 0) + t1 - t0, 3)
    CHECKS = CHECKS[:4] + ([] if DB else CHECKS[4:5]) + ((lambda *q, **k: BG.pulley_checks(*q, MOVE, k["sides"])) if PULLEY else (lambda *q, **k: BG.thrust_checks(*q, MOVE)) if THRUST else (lambda *q, **k: BG.push_checks(*q, MOVE)) if PUSH else (lambda *q, **k: BG.pull_checks(*q, MOVE)) if PULL else (lambda *q, **k: BG.cable_checks(*q, MOVE)) if CABLE else (lambda *q, **k: BG.legs_checks(*q, MOVE)) if LEGS else (lambda *q, **k: BG.bench_checks(*q, MOVE, **k)) if BENCH else (lambda *q, **k: BG.curl_checks(*q, **k, reach={"over": .018}.get(spec.get("check", {}).get("palm_turns"), .012) if spec.get("check", {}).get("palm_turns") else .008, kind=spec.get("check", {}).get("curl"))) if not MOVE else (lambda *q, **k: BG.hinge_checks(*q, MOVE, bar=k["bar"])) if HINGE else lambda *q, **k: BG.shoulder_checks(*q, MOVE, **k))(rows, curl_at["start"], curl_at["end"], jump, tm.get("end", 0) + tm.get("other", 0), tm.get("low", tm.get("start", 0)), bar=not DB, sides="".join(clip.hand_obs) if DB and not FREE else "LR")
    if FREE:   # nothing in the hands: the rules for a handle say nothing
        CHECKS = [q for q in CHECKS if not q[0].startswith(("hands on the bar", "grip line", "fingers and thumb", "skin inside"))]
    if ONE and any("shoe_pad" in r for r in rows):
        CHECKS.append(("kneeling foot's shoe to the bench, nearest (m)", mn("shoe_pad"), mn("shoe_pad") > -.004))
    if SEATED:
        CHECKS += BG.seat_checks(rows)
    CHECKS += BG.camera_checks(spec)
    if posts:
        CHECKS += BG.post_checks(rows)
    if OTHER:
        CHECKS += BG.other_hand_checks(rows, OTHER)
    if "other" in at:   # one arm after the other
        CHECKS += BG.alternate_checks(rows)
    CHECKS.append(("bar or dumbbell to the shorts, nearest (m)", mn("cloth"), mn("cloth") > .002))
    if MOVE in BG.SPLITS and "step" in BG.SPLITS[MOVE] and ch.get("shoes") is not None:   # a foot that steps: never under the floor, on it while it stands
        s_ = BG.SPLITS[MOVE]["step"]; on = [a or b for a, b in zip(BG.stands(rows, s_, rows[0]), BG.stands(rows, s_, rows[curl_at["end"]]))]; v = [r["shoe_" + s_] for r, o in zip(rows, on) if o and "shoe_" + s_ in r]
        CHECKS.append(("shoe of the stepping foot: lowest on any frame, highest while it stands (m)", (round(mn("shoe_" + s_), 4), round(max(v), 4)), -.006 < mn("shoe_" + s_) and max(v) < .008))
    elif MOVE in BG.SPLITS and ch.get("shoes") is not None:
        CHECKS.append(("back shoe on the floor or bench, nearest point least / most (m)", (round(mn("shoe_R"), 4), round(mx("shoe_R"), 4)), (-.012 if solids else -.006) < mn("shoe_R") and mx("shoe_R") < .008))
else:
    CHECKS += [(f"bar to the chest in pose {t} (m)", touch, -.006 < touch < .002), ("bar to the trunk, nearest on any frame (m)", mn("bar_trunk"), mn("bar_trunk") > -.006),
          ("bar to the head, nearest (m)", mn("bar_head"), mn("bar_head") > .05), ("bar to arm and leg, nearest (m)", min(mn("bar_arm"), mn("bar_leg")), min(mn("bar_arm"), mn("bar_leg")) > .005),
          ("plates to the body, nearest (m)", mn("plate_body"), mn("plate_body") > .05), ("bar and plates to bench and rack, nearest (m)", mn("bar_rack"), mn("bar_rack") > .02)]
if pads:
    FREE = BENCH and (BG.BENCHES[MOVE].get("over") or BG.BENCHES[MOVE].get("upright"))   # overhead on an upright pad: the pad ends at the shoulders, so the head only has to stay clear of it
    ok = lambda k, x, y: ((round(mn(k), 4), round(mx(k), 4)), x < mn(k) and mx(k) < y)
    CHECKS += [("upper back to the pad, least / most (m)", *ok("pad_back", -.008, .002)), ("hips to the pad, least / most (m)", *ok("pad_hips", -.008, .008 if BENCH and BG.BENCHES[MOVE].get("floor") else .002)),   # on a hard floor the shorts keep the skin off
               ("skin of the head to the pad (hair between), least / most (m)", *ok("pad_head", .002, 9. if FREE else .012)), ("arm and hand to the pad, nearest (m)", mn("pad_arm"), mn("pad_arm") > (.005 if not (BENCH and BG.BENCHES[MOVE].get("floor")) else -.004))]
    if hair is not None:
        CHECKS.append(("hair to the pad, least / most (m)", *ok("hair_pad", *((.002, 9.) if FREE else (-.010, .003)))))
if ch.get("shoes") is not None and MOVE not in BG.EXTENSIONS and MOVE not in BG.CALVES and not HANGING and not PUSH:
    CHECKS.append(("soles to the floor or foot plate (m)", (round(mn("sole"), 4), round(mx("sole"), 4)), abs(mn("sole")) < .004 and abs(mx("sole")) < .004))
CHECKS += [("feet move (m)", drift, drift < .002), ("elbow bend, least / most (deg)", (round(mn("elbow_L"), 1), round(mx("elbow_L"), 1)), mn("elbow_L") > 4),
           ("wrist off straight, worst (deg)", mx("wrist_L") if ONE or OTHER or BG.CALVES.get(MOVE, {}).get("wall") else both("wrist"), (mx("wrist_L") if ONE or OTHER or BG.CALVES.get(MOVE, {}).get("wall") else both("wrist")) < (BG.SQUATS[MOVE]["wrist"] if SQUAT else 42 if CARRY else 75 if spec.get("check", {}).get("curl") == "wrist" else BG.WRISTS.get(MOVE, 25))), *([] if CURL or SQUAT else [(f"forearm off upright in pose {t} (deg)", max(rows[at[t]]["fore_L"], rows[at[t]]["fore_R"]), max(rows[at[t]]["fore_L"], rows[at[t]]["fore_R"]) < (46 if LAT or CARRY else 8))]),
           ("upper-arm twist, biggest step (deg)", max(step("twist_L"), step("twist_R")), max(step("twist_L"), step("twist_R")) < 8), ("last frame vs first, furthest skin point (m)", seam, seam < .001)]
if STAND:
    CHECKS = [c for c in CHECKS if " pad" not in c[0] and " bench" not in c[0]]
for nm, val, good in CHECKS:
    print("CHECK", "PASS" if good else "FAIL", nm, "=", round(val, 5) if isinstance(val, float) else val)

if "--closeups" in opt:
    out = opt["--closeups"]; os.makedirs(out, exist_ok=True); look.setup_world_and_render(sc, res=int(opt.get("--res", 480)), samples=12)
    cam = bpy.data.objects.new("C", bpy.data.cameras.new("C")); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 60; yaw0 = spec["camera"]["yaw"]
    # chest from the clip's side, near and far hand, both armpits, head on the pad, from the side
    views = {"chest": (yaw0, 55, 1.5, "chest"), "handL": (yaw0, 20, .9, "handL"), "handR": (-60, 20, .9, "handR"), "pitL": (60, 20, 1.2, "shL"), "pitR": (-60, 20, 1.2, "shR"), "head": (90, 5, 1.3, "head"), "side": (90, 4, 4.4, "all")}
    aim0 = Vector((0, .3, .7))
    if LAT:   # the back from the clip's side, both hands, both shoulders from behind, seat and thigh pad, bar at the chest, from the side
        aim0 = Vector((0, -.35, 1.08))
        views = {"back": (yaw0, 14, 1.7, "back"), "handL": (yaw0, 14, .9, "handL"), "handR": (220, 14, .9, "handR"), "shoulderL": (120, 14, 1.1, "shL"), "shoulderR": (220, 14, 1.1, "shR"),
                 "seat": (100, 12, 1.6, "seat"), "front": (30, 12, 2.0, "back"), "side": (90, 4, 4.8, "all")}
    if CARRY:   # hands and bar on the back, both feet, the knee fold, belly and thigh, hips from behind (muscles there), from the side
        aim0 = Vector((0, 0, .85))
        views = {"bar_back": (150, 22, 1.5, "back"), "handL": (yaw0, 14, .9, "handL"), "handR": (-40, 14, .9, "handR"), "front": (20, 12, 2.2, "hips"), "knee": (yaw0, 8, 1.2, "knee"),
                 "hips": (135, 10, 1.7, "hips"), "feet": (yaw0, 20, 1.3, "feet"), "side": (90, 4, 5.0, "all")}
    if CURL:   # both hands, both elbows from the front, bar and thighs from the side, both feet, from the side
        aim0 = Vector((0, -.1, .87))
        views = {"arms": (yaw0, 10, 2.0, "back"), "handL": (yaw0, 14, .9, "handL"), "handR": (-40, 14, .9, "handR"), "elbowL": (20, 6, 1.0, "elL"), "elbowR": (-20, 6, 1.0, "elR"),
                 "hips": (75, 8, 1.7, "hips"), "feet": (yaw0, 20, 1.3, "feet"), "side": (90, 4, 5.0, "all")}
        if MOVE:   # the shoulder skin from the front, the side, behind and above
            [views.pop(v) for v in ("elbowL", "elbowR", "hips")]; views.update(shoulderL=(20, 10, 1.1, "shL"), shoulderR=(-20, 10, 1.1, "shR"), sideL=(80, 15, 1.1, "shL"), behindL=(150, 15, 1.2, "shL"))
        if CABLE or PULL:   # the back from the clip's side, the handle from the side and above, seat and hips
            [views.pop(v) for v in ("shoulderL", "shoulderR")]; views.update(back=(yaw0, 14, 1.7, "back"), handle=(75, 25, 1.0, "bar"), hips=(110, 10, 1.7, "hips"))
        if LEGS:   # the thighs from the clip's side, the knees from the front, soles or shin pad, hips and seat, the head on its pad
            aim0 = Vector((0, -.1, .6)); [views.pop(v) for v in ("arms", "shoulderL", "shoulderR", "sideL", "behindL")]
            views.update(thighs=(yaw0, 25, 1.7, "knee"), kneesfront=(15, 20, 1.6, "knee"), feet=(80, 5, 1.3, "feet"), hips=(75, 10, 1.6, "hips"), head=(90, 5, 1.2, "head"), above=(100, 65, 2.2, "hips"))
        if BENCH:   # the chest from the clip's side and from above, both armpits, the head on its pad, hips and seat
            aim0 = Vector((0, .25, .7)); [views.pop(v) for v in ("arms", "sideL", "behindL")]
            views.update(chest=(yaw0, 55, 1.5, "chest"), above=(0, 80, 1.7, "chest"), shoulderL=(60, 20, 1.2, "shL"), shoulderR=(-60, 20, 1.2, "shR"), head=(90, 5, 1.3, "head"), hips=(75, 10, 1.6, "hips"))
            if BG.BENCHES[MOVE].get("over"):   # overhead on an upright pad: both shoulders and the face from the clip's side
                aim0 = Vector((0, .05, .95)); views.update(chest=(yaw0, 12, 1.3, "head"), shoulderL=(20, 10, 1.1, "shL"), shoulderR=(-20, 10, 1.1, "shR"))
            if BG.BENCHES[MOVE].get("ext"):   # only the elbow moves: the triceps of both arms, the bar over the head from the side and from above
                aim0 = Vector((0, .3, .8)); views.update(chest=(yaw0, 15, 1.4, "elL"), shoulderL=(75, 10, 1.2, "elL"), shoulderR=(-20, 10, 1.2, "elR"), head=(90, 5, 1.6, "head"))
        if PUSH:   # the chest from the clip's side and from low in front, both hands, the shoes at the toes
            aim0 = Vector((0, .4, .3)); [views.pop(v) for v in ("arms", "behindL")]; views.update(chest=(yaw0, spec["camera"]["pitch"], 1.7, "chest"), shoes=(80, 6, 1.0, "feet"), hands=(10, 30, 1.6, "bar"))
        if THRUST:   # the buttocks from the clip's side and from low at the feet, head and shoulders on the floor or bench
            aim0 = Vector((0, -.5, .3)); [views.pop(v) for v in ("arms", "behindL")]; views.update(hips=(yaw0, spec["camera"]["pitch"], 1.7, "hips"), hipslow=(25, 4, 1.7, "hips"), head=(90, 5, 1.3, "head"))
        if HINGE:   # the back, seat and thighs from the clip's side and from behind, the bar at the shins and thighs
            [views.pop(v) for v in ("shoulderL", "shoulderR")]; views.update(arms=(yaw0, 25, 2.0, "back"), hips=(yaw0, 10, 1.7, "hips"), hipsback=(175, 12, 1.7, "hips"), bar_legs=(60, 12, 1.5, "bar"))
    for f in sorted({at["start"] if not CURL else 0, (at["start"] + at["end"]) // 2 or 1 if not CURL else curl_at["end"] // 2, at["end"]}):
        sc.frame_set(f); R.update()
        aim = {"bar": clip.lever_ob.matrix_world.translation.copy(), "handL": grip("L"), "handR": grip("R"), "elL": W("lowerarm01.L"), "elR": W("lowerarm01.R"), "shL": W("upperarm01.L"), "shR": W("upperarm01.R"), "head": W("head"), "all": aim0, "hips": W("root"), "knee": W("lowerleg01.L"), "feet": (W("foot.L") + W("foot.R")) / 2, "seat": Vector((0, -.2, .6)), "back": (W("upperarm01.L") + W("upperarm01.R")) / 2 + Vector((0, 0, -.05)),
               "chest": (W("upperarm01.L") + W("upperarm01.R")) / 2 + Vector((0, -.08, .08))}
        for v, (yaw, pitch, dist, what) in views.items():
            y, p = math.radians(yaw), math.radians(pitch); q = aim[what]
            cam.location = q + dist * Vector((math.sin(y) * math.cos(p), -math.cos(y) * math.cos(p), math.sin(p))); cam.rotation_euler = (q - cam.location).to_track_quat("-Z", "Y").to_euler()
            look.setup_lights(sc, q, yaw); sc.render.filepath = os.path.join(out, f"cu_{v}_{f:03d}.png"); bpy.ops.render.render(write_still=True)
    print("DONE", out)
