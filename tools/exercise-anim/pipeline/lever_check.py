"""Numbers for a rigid-lever recipe on EVERY frame (24 Dec 2026, T-bar row machine), and close-ups on request.

blender -b --addons bl_ext.user_default.mpfb --python lever_check.py -- <spec> [--step=1] [--closeups=<out dir>]
Prints per frame: hand off its grip (m), lever length and pivot, plates / beam / cross bar to the body (m, negative =
cut in, the fists are left out), ankles, back angle, elbow bend, wrist off rest, upper-arm twist, shoulder skin.
Ends with one CHECK line per rule: PASS or FAIL."""
import sys, os, json, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import json as _j   # the recipe names its look; it must be known before the look is loaded (24 Dec 2026)
_s = _j.load(open(sys.argv[sys.argv.index("--") + 1], encoding="utf-8"))
for _k, _v in {"FA_LIT": ",".join(_s.get("primary", []) + _s.get("secondary", [])), **({"FA_STYLE": _s["style"]} if _s.get("style") else {}), **_s.get("env", {})}.items():   # "env": look settings of the recipe
    os.environ.setdefault(_k, _v if isinstance(_v, str) else _j.dumps(_v))
import bpy
import numpy as np
from mathutils import Vector
from forgeanim import character, look, rig as R, animate as A, report as REP

a = sys.argv[sys.argv.index("--") + 1:]
opt = {x.split("=", 1)[0]: x.split("=", 1)[1] for x in a[1:] if "=" in x}
spec = json.load(open(a[0], encoding="utf-8"))
if "--fps" in opt:   # quick look: fewer frames baked
    spec["timing"]["fps"] = int(opt["--fps"])
import time; t0 = time.time()
ch = character.build_character(); rig = ch["rig"]; body = ch["body"]; ctl = R.setup(rig)
clip = A.Clip(spec, ch, ctl); clip.build_props(); clip.highlight(); print('T build', round(time.time() - t0, 1)); n = clip.bake(); print('T bake', round(time.time() - t0, 1), n)
sc = bpy.context.scene; W = lambda b: R.world_head(rig, b)
lv = clip.lever; code, side = REP._labels(body, rig)
notfist = (code >= 0) & (code != 1); legs = np.isin(code, (3, 4, 6, 7))
P0 = np.array(lv["pivot"]); gy, gz = lv["grip"]; end = lv["end"]; w = lv.get("beam", 0.055)
py0, py1 = end + 0.02, end + 0.02 + len(lv["plates"]) * (lv.get("plate_t", 0.04) + 0.004); pr = max(lv["plates"])


def cyl_dist(Q, c0, c1, r, ax):
    """signed distance to a cylinder along local axis ax, from c0 to c1"""
    o = [i for i in range(3) if i != ax]
    d_ax = np.maximum(c0 - Q[:, ax], Q[:, ax] - c1); d_r = np.hypot(Q[:, o[0]], Q[:, o[1]]) - r
    return np.where((d_ax > 0) & (d_r > 0), np.hypot(d_ax, d_r), np.maximum(d_ax, d_r))


yk = lv.get("yoke"); PAD = None
_sh = R.world_head(rig, "upperarm01.L")
for i_, pt_ in enumerate(spec.get("machine", {}).get("parts", [])):
    if pt_.get("role") == "pad":   # a chest pad: its flat top must touch chest and belly on every frame
        PAD = (np.array(clip.machine_objs[i_].matrix_world), np.array(pt_["size"]) / 2)
_nm = {g.index: g.name for g in body.vertex_groups}; _bn = {b.name for b in rig.data.bones}
fing = {}   # skin points of each finger, by their strongest bone
for v in body.data.vertices:
    w_ = [(g.weight, _nm[g.group]) for g in v.groups if _nm[g.group] in _bn]
    if w_ and code[v.index] >= 0 and max(w_)[1].startswith("finger"):
        n_ = max(w_)[1]; fing.setdefault((n_[6], n_[-1]), []).append(v.index)
trunk_ = np.array([code[v.index] >= 0 and any(g.weight > .5 and _nm[g.group].startswith(("spine", "breast", "root", "pelvis")) for g in v.groups) for v in body.data.vertices])


faces = np.array([list(p.vertices)[:3] for p in body.data.polygons if all(code[v] >= 0 for v in p.vertices)])
def areas(P):
    return 0.5 * np.linalg.norm(np.cross(P[faces[:, 1]] - P[faces[:, 0]], P[faces[:, 2]] - P[faces[:, 0]]), axis=1)
restP = np.array([tuple(rig.matrix_world @ (body.matrix_world @ v.co)) for v in body.data.vertices]) if False else None
rows = []; first = None; P_first = None
for f in list(range(0, n, int(opt.get("--step", 1)))) + ([n - 1] if (n - 1) % int(opt.get("--step", 1)) else []):
    sc.frame_set(f); R.update()
    M = np.array(clip.lever_ob.matrix_world); P = REP.posed_positions(body)
    Q = (P - M[:3, 3]) @ M[:3, :3]                    # into the lever's frame (M is a pure rotation + move)
    r = {"f": f}
    for s in R.SIDES:
        Wm = clip.ctl[f"hand.{s}"].matrix_world @ clip.G[s]
        real = rig.matrix_world @ rig.pose.bones[f"wrist.{s}"].matrix @ clip.G[s]
        r["hand_" + s] = round((real.translation - clip.lever_grip(s)).length, 4)
        r["axis_" + s] = round(math.degrees(min(real.to_3x3().col[0].angle(Vector((1, 0, 0))), real.to_3x3().col[0].angle(Vector((-1, 0, 0))))), 1)
        r["ctl_axis_" + s] = round(math.degrees(min(Wm.to_3x3().col[0].angle(Vector((1, 0, 0))), Wm.to_3x3().col[0].angle(Vector((-1, 0, 0))))), 1)
        r["ctl_off_" + s] = [round((Wm.translation - clip.lever_grip(s)).length, 4), round((clip.ctl[f"hand.{s}"].matrix_world.translation - W(f"wrist.{s}")).length, 4)]
        S, E, Wr = W(f"upperarm01.{s}"), W(f"lowerarm01.{s}"), W(f"wrist.{s}")
        r["elbow_" + s] = round(math.degrees((E - S).angle(Wr - E)), 1)
        r["wrist_" + s] = round(math.degrees(clip._wrist_off_rest(s)), 1)
        r["ankle_" + s] = [round(c, 4) for c in W(f"foot.{s}")]
    det = float(np.linalg.det(M[:3, :3])); g = clip.lever_grip("L"); g2 = clip.lever_grip("R")
    r["lever_len"] = round(((g + g2) / 2 - Vector(P0)).length, 5); r["scale"] = round(det, 5)
    r["pivot"] = [round(float(c), 5) for c in M[:3, 3]]
    pl = cyl_dist(Q, py0, py1, pr, 1)
    r["plate_legs"] = round(float(pl[legs].min()), 3); r["plate_body"] = round(float(pl[notfist].min()), 3)
    k = int(np.where(notfist)[0][np.argmin(pl[notfist])]); r["plate_near"] = REP.PARTS[code[k]]
    bx = np.stack([np.abs(Q[:, 0]) - w / 2, np.maximum(-0.05 - Q[:, 1], Q[:, 1] - end), np.abs(Q[:, 2]) - 0.6 * w], 1)
    bd = np.linalg.norm(np.maximum(bx, 0), axis=1) + np.minimum(bx.max(1), 0)
    r["beam_body"] = round(float(bd[notfist].min()), 3); k = int(np.where(notfist)[0][np.argmin(bd[notfist])]); r["beam_near"] = REP.PARTS[code[k]]
    H = Q - np.array([0, gy, gz]); hl = lv["grip_x"] + 0.085
    if yk:
        Ha = H * np.array([1, 1, 1]); Ha[:, 0] = np.abs(H[:, 0]); o_ = lv["grip_x"] + yk["out"]
        bar = cyl_dist(Ha, yk["x"], o_, yk["r"], 0)
        up_ = np.stack([np.abs(Ha[:, 0] - yk["x"]) - .015, np.abs(H[:, 1]) - .02, np.maximum(-gz - H[:, 2], H[:, 2] - .01)], 1)
        up_ = np.linalg.norm(np.maximum(up_, 0), axis=1) + np.minimum(up_.max(1), 0)
        r["yoke_body"] = round(float(up_[notfist].min()), 3); r["yoke_hand"] = round(float(up_[code == 1].min()), 3)
        t_ = {k: float(bar[ix].min()) for k, ix in fing.items()}
        r["finger_gap"] = round(max(t_.values()), 4); r["finger_in"] = round(-min(t_.values()), 4); r["loose"] = max(t_, key=t_.get)
    else:
        bar = cyl_dist(H, -hl, hl, 0.0195, 0)
    if PAD:
        Mp, hs = PAD; Qp = (P - Mp[:3, 3]) @ Mp[:3, :3]; dp = hs[2] - Qp[:, 2]   # + = under the pad's top (its local y runs from head to hips or back)
        on = trunk_ & (np.abs(Qp[:, 0]) < hs[0]) & (np.abs(Qp[:, 1]) < hs[1]); hi_ = Qp[:, 1] * (1 if Mp[2, 1] > 0 else -1) > 0
        r["pad_chest"] = round(float(dp[on & hi_].max()), 4); r["pad_belly"] = round(float(dp[on & ~hi_].max()), 4)
        ae = (np.isin(code, (2,))) ; bx_ = np.abs(Qp) - hs; r["pad_arm"] = round(float((np.linalg.norm(np.maximum(bx_, 0), axis=1) + np.minimum(bx_.max(1), 0))[ae | (code == 1)].min()), 3)
    far = notfist & (code != 2)
    r["bar_body"] = round(float(bar[far].min()), 3); k = int(np.where(far)[0][np.argmin(bar[far])]); r["bar_near"] = REP.PARTS[code[k]]
    T = A.torso_frame(rig); r["back_deg"] = round(math.degrees(math.asin(max(-1, min(1, T.to_3x3().col[2].z)))), 1)   # above level
    r["sh"] = [round(c, 3) for c in W("upperarm01.L")]; r["el"] = [round(c, 3) for c in W("lowerarm01.L")]; r["grip"] = [round(c, 3) for c in g]
    r["knee"] = [round(c, 3) for c in W("lowerleg01.L")]
    ar = areas(P); C = P[faces].mean(1)
    if first is None:
        first = ar; P_first = P; near = {s: np.linalg.norm(C - np.array(W(f"upperarm01.{s}")), axis=1) < 0.14 for s in R.SIDES}
    ra = ar / np.maximum(first, 1e-9)
    r["skin"] = [round(float((ra[near["L"]] < .4).mean()), 3), round(float((ra[near["L"]] > 2.5).mean()), 3)]
    pb = rig.pose.bones["upperarm01.L"]; q = ((pb.parent.bone.matrix_local.inverted() @ pb.bone.matrix_local).inverted() @ (pb.parent.matrix.inverted() @ pb.matrix)).to_quaternion()
    r["ua_twist"] = round((math.degrees(2 * math.atan2(q.y, q.w)) + 180) % 360 - 180, 1)
    r["low_feet"] = {k: round(v[0], 4) for k, v in REP.lows(body, rig).items() if k.startswith("feet")} if f in (0, n - 1) else None
    rows.append(r); last = P
for r in rows:
    if "--fps" in opt or r["f"] % 9 == 0 or r["f"] in (0, 33, n - 1):
        print("NUM", json.dumps(r))
mx = lambda k: max(r[k] for r in rows); mn = lambda k: min(r[k] for r in rows)
rng = lambda k: round(mx(k) - mn(k), 4)
drift = max(max(abs(r["ankle_" + s][i] - rows[0]["ankle_" + s][i]) for r in rows for i in range(3)) for s in R.SIDES)
tw = [r["ua_twist"] for r in rows]; jump = max(abs(x - y) for x, y in zip(tw, tw[1:])) if len(tw) > 1 else 0
seam = float(np.linalg.norm(last - P_first, axis=1)[code >= 0].max())
el = [r["elbow_L"] for r in rows]
for nm, val, ok in [
        ("hands on the grips, worst (m)", max(mx("hand_L"), mx("hand_R")), max(mx("hand_L"), mx("hand_R")) < 0.004),
        ("grip line off the handle, worst (deg)", max(mx("axis_L"), mx("axis_R")), max(mx("axis_L"), mx("axis_R")) < 3),
        ("lever length change (m)", rng("lever_len"), rng("lever_len") < 1e-4),
        ("pivot moves", len({tuple(r["pivot"]) for r in rows}) - 1, len({tuple(r["pivot"]) for r in rows}) == 1),
        ("plates to the legs, nearest (m)", mn("plate_legs"), mn("plate_legs") > 0.02),
        ("plates to the body, nearest (m)", mn("plate_body"), mn("plate_body") > 0.02),
        ("beam to the body, nearest (m)", mn("beam_body"), mn("beam_body") > 0.005),
        ("cross bar to the body, nearest (m)", mn("bar_body"), mn("bar_body") > -0.005),
        *([("fingers and thumb off the handle, worst (m)", mx("finger_gap"), mx("finger_gap") < .002), ("skin inside the handle, worst (m)", mx("finger_in"), mx("finger_in") < .004),
           ("yoke to the body, nearest (m)", mn("yoke_body"), mn("yoke_body") > .01), ("yoke to the hand, nearest (m)", mn("yoke_hand"), mn("yoke_hand") > .002)] if yk else []),
        *([("chest in the pad, least / most (m)", (mn("pad_chest"), mx("pad_chest")), mn("pad_chest") > 0 and mx("pad_chest") < .012), ("belly in the pad, least / most (m)", (mn("pad_belly"), mx("pad_belly")), mn("pad_belly") > 0 and mx("pad_belly") < .012),
           ("arm and hand to the pad, nearest (m)", mn("pad_arm"), mn("pad_arm") > .01)] if PAD else []),
        ("feet move (m)", round(drift, 4), drift < 0.002),
        ("back angle change (deg)", rng("back_deg"), rng("back_deg") < 2),
        ("wrist off straight, worst (deg)", max(mx("wrist_L"), mx("wrist_R")), max(mx("wrist_L"), mx("wrist_R")) < 25),
        ("upper-arm twist: range / biggest step (deg)", (round(max(tw) - min(tw), 1), round(jump, 1)), jump < 8),
        ("elbow bend, least / most (deg)", (min(el), max(el)), min(el) > 4),
        ("last frame vs first, furthest skin point (m)", round(seam, 5), seam < 0.001)]:
    print("CHECK", "PASS" if ok else "FAIL", nm, "=", val)

if "--probe" in a:   # which way a bone's angles move the left shoulder joint (torso frame: out, forward, up)
    sc.frame_set(0); R.update(); T0 = A.torso_frame(rig).inverted(); s0 = T0 @ W("upperarm01.L")
    for bn in ("clavicle.L", "shoulder01.L"):
        pb = rig.pose.bones[bn]
        for i in range(3):
            sc.frame_set(0); pb.rotation_mode = "XYZ"; e = [0, 0, 0]; e[i] = math.radians(10); pb.rotation_euler = e; R.update()
            print("PROBE", bn, "XYZ"[i], "+10 deg moves the shoulder", [round(c, 3) for c in (T0 @ W("upperarm01.L")) - s0])
        pb.rotation_euler = (0, 0, 0)

if "--closeups" in opt:
    out = opt["--closeups"]; os.makedirs(out, exist_ok=True)
    look.setup_world_and_render(sc, res=int(opt.get("--res", 480)), samples=12)
    for o in clip.lever_ob.children:
        look.add_outline(o)
    cam = bpy.data.objects.new("C", bpy.data.cameras.new("C")); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 60
    yaw0 = spec["camera"]["yaw"]
    keys = spec["timing"]["keys"]; t = [k[0] for k in keys]
    fr = [0] + [int(round((t[1] + (t[2] - t[1]) * u) * 30)) for u in (.35, .6)] + [int(round(t[2] * 30)), int(round((t[3] + (t[4] - t[3]) * .5) * 30))]
    views = {"backL": (yaw0, 14, 1.3, "sh", "L"), "backR": (-yaw0, 14, 1.3, "sh", "R"), "pitL": (60, -5, 1.3, "sh", "L"), "handL": (yaw0, 10, 0.9, "hand", "L"),
             "handR": (-60, 10, 0.9, "hand", "R"), "side": (90, 4, 4.2, "all", "L"), "front": (25, 8, 4.4, "all", "L"), "rear": (180, 8, 4.4, "all", "L")}
    for f in fr:
        sc.frame_set(f); R.update()
        for v, (yaw, pitch, dist, what, s) in views.items():
            c = {"sh": W(f"upperarm01.{s}") + Vector((0, 0.05, -0.05)), "hand": clip.lever_grip(s), "all": Vector((0, 0.1, 0.85))}[what]
            y, p = math.radians(yaw), math.radians(pitch)
            cam.location = c + dist * Vector((math.sin(y) * math.cos(p), -math.cos(y) * math.cos(p), math.sin(p)))
            cam.rotation_euler = (c - cam.location).to_track_quat("-Z", "Y").to_euler()
            look.setup_lights(sc, c, yaw)
            sc.render.filepath = os.path.join(out, f"cu_{v}_{f:03d}.png"); bpy.ops.render.render(write_still=True)
    print("DONE", out)
