"""Numbers for a recipe with the field "flow" (27 Dec 2026: hanging, floor, plank, jump and walk moves), on the finished body in Blender; the same lines as the drawing tool, see forgeanim/flow_checks.py.

blender -b --addons bl_ext.user_default.mpfb --python flow_check.py -- <spec> [--closeups=<out dir>] [--res=480]
Ends with one CHECK line per rule: PASS or FAIL."""
import sys, os, json, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
a = sys.argv[sys.argv.index("--") + 1:]
spec = json.load(open(a[0], encoding="utf-8"))
for k_, v_ in {"FA_LIT": ",".join(spec.get("primary", []) + spec.get("secondary", [])), **({"FA_STYLE": spec["style"]} if spec.get("style") else {}), **spec.get("env", {})}.items():   # before the look is loaded
    os.environ.setdefault(k_, v_ if isinstance(v_, str) else json.dumps(v_))
import bpy
import numpy as np
from mathutils import Vector
from forgeanim import character, look, rig as R, animate as A, report as REP, bar_gaps as BG, flow_checks as FC, arc

opt = {x.split("=", 1)[0]: x.split("=", 1)[1] for x in a[1:] if "=" in x}
ch = character.build_character(); rig = ch["rig"]; body = ch["body"]; ctl = R.setup(rig)
clip = A.Clip(spec, ch, ctl); clip.build_props(); clip.highlight(); n = clip.bake()
sc = bpy.context.scene; W = lambda b: np.array(R.world_head(rig, b)); deg = math.degrees; MOVE = spec["check"]["move"]; F_ = FC.FLOWS.get(MOVE, {})
code, side = REP._labels(body, rig); names = {g.index: g.name for g in body.vertex_groups}; bones = {b.name for b in rig.data.bones}
top = np.array([max([(g.weight, names[g.group]) for g in v.groups if names[g.group] in bones], default=(0, ""))[1] if code[v.index] >= 0 else "" for v in body.data.vertices])
rest = np.array([tuple(p) for p in character.rest_positions(body)]); FACES = np.array([tuple(p.vertices) for p in body.data.polygons if len(p.vertices) == 4 and all(code[i] >= 0 for i in p.vertices)])
M = FC.masks(rest, top); SETS = {s: BG.arm_sets(rest, FACES, top, s) for s in R.SIDES}; fps, keys, _ = clip.timeline()
at_f = {k[1]: min(n - 1, int(round(k[0] * fps))) for k in reversed(keys)}; must = set(at_f.values()) | {n - 1}
d0 = {s: (rig.data.bones[f"wrist.{s}"].matrix_local.to_3x3().inverted() @ rig.data.bones[f"lowerarm02.{s}"].matrix_local.to_3x3().col[1]) for s in R.SIDES}


def joints():
    J = {"low": W("spine05"), "neck": W("neck01"), "head": W("head")}; q = clip.flow_now
    for s in R.SIDES:
        j = {"hip": W(f"upperleg01.{s}"), "knee": W(f"lowerleg01.{s}"), "ankle": W(f"foot.{s}"), "sh": W(f"upperarm01.{s}"), "elbow": W(f"lowerarm01.{s}"), "wrist": W(f"wrist.{s}")}; pb = rig.pose.bones
        if "hand." + s in q:
            h = np.array((rig.matrix_world @ pb[f"wrist.{s}"].matrix @ clip.G[s]).translation); g = np.array(q["hand." + s][:3]) * [1 if s == "L" else -1, 1, 1]
            d = pb[f"wrist.{s}"].matrix.to_3x3().inverted() @ pb[f"lowerarm02.{s}"].matrix.to_3x3().col[1]; j.update(hand=h, hand_mm=float(np.linalg.norm(h - g)) * 1000, wrist_off=deg(d.angle(d0[s])))
        J[s] = j
    return J


def things(nm):
    """the points of shoes or hair as they stand on this frame"""
    ev = ch[nm].evaluated_get(bpy.context.evaluated_depsgraph_get()); me = ev.to_mesh(); H = np.array([tuple(ev.matrix_world @ v.co) for v in me.vertices]); ev.to_mesh_clear(); return H


cache = {}; u_of = lambda f: clip.pose_at(f / fps, keys, cache)["flow"]["u"]
rows = []; at = {}; first = b1 = b2 = None; jump = 0.; skin = code >= 0; low_things = {}
for f in range(n):
    sc.frame_set(f); R.update(); P = REP.posed_positions(body); clip.flow_now = arc.flow(spec["flow"], u_of(f))
    if first is None: first = P
    if b2 is not None: jump = max(jump, float(np.linalg.norm(P - 2 * b1 + b2, axis=1)[skin].max()))
    b2, b1 = b1, P; last = P
    if f % 2 and f not in must: continue
    for k, v in at_f.items():
        if v == f: at[k] = len(rows)
    r = FC.frame(P, FACES, rest, M, SETS, joints()); rows.append(r)
    for nm in ("shoes", "hair"):   # the shoes stand lower than the skin of the foot: nothing under the floor
        if ch.get(nm) is not None and (f % 6 == 0 or f in must):
            low_things[nm] = min(low_things.get(nm, 9.), float(things(nm)[:, 2].min()))
times = {f"{p}>{q}": round(t1 - t0, 2) for (t0, p, *_), (t1, q, *_) in zip(keys, keys[1:])}; seam = float(np.linalg.norm(first - last, axis=1)[skin].max())
for k, i in at.items():
    print("NUM", k, json.dumps({k_: (round(v, 3) if isinstance(v, float) else v) for k_, v in rows[i].items() if not k_.startswith("@")}, default=lambda v: np.round(np.asarray(v, float), 3).tolist())[:1500])
C = FC.checks(rows, F_, at, jump, times) + [(f"{k} under the floor, lowest (m)", v, v > F_.get("low", -.004) - .003) for k, v in low_things.items()] + ([("last frame vs first, furthest skin point (m)", seam, seam < .001)] if F_.get("loop", True) else [])
for nm, val, good in C:
    print("CHECK", "PASS" if good else "FAIL", nm, "=", round(val, 5) if isinstance(val, float) else val)

if "--closeups" in opt:   # the clip's side nearer, exact side, front, back, both hands, both feet
    out = opt["--closeups"]; os.makedirs(out, exist_ok=True); look.setup_world_and_render(sc, res=int(opt.get("--res", 480)), samples=12)
    cam = bpy.data.objects.new("C", bpy.data.cameras.new("C")); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 60; yaw0, pit = spec["camera"]["yaw"], spec["camera"]["pitch"]
    ends = sorted({v for v in at_f.values()}); shots = sorted({ends[0], ends[-1], *([at_f["end"], at_f["end"] // 2] if "end" in at_f else ends)})
    for f in shots:
        sc.frame_set(f); R.update(); P = REP.posed_positions(body)[skin]; mid = Vector(((P.min(0) + P.max(0)) / 2).tolist()); big = float((P.max(0) - P.min(0)).max()) * 2.6
        has = [s for s in R.SIDES if "hand." + s in arc.flow(spec["flow"], 0)]; aim = {"all": mid, "trunk": Vector(((W("spine03") + W("root")) / 2).tolist()), "feet": Vector(((W("foot.L") + W("foot.R")) / 2).tolist()), **{"hand" + s: Vector(W(f"wrist.{s}").tolist()) for s in has}, **{"sh" + s: Vector(W(f"upperarm01.{s}").tolist()) for s in R.SIDES}}
        views = {"trunk": (yaw0, pit, 1.9, "trunk"), "side": (90, 4, big, "all"), "front": (5, 6, big, "all"), "back": (175, 10, big, "all"), "feet": (yaw0, 20, 1.3, "feet"), "shoulderL": (60, 15, 1.2, "shL"), "shoulderR": (-60, 15, 1.2, "shR"), **{"hand" + s: (yaw0 if s == "L" else -40, 18, .9, "hand" + s) for s in has}}
        for v, (yaw, pitch, dist, what) in views.items():
            y, p = math.radians(yaw), math.radians(pitch); q = aim[what]
            cam.location = q + dist * Vector((math.sin(y) * math.cos(p), -math.cos(y) * math.cos(p), math.sin(p))); cam.location.z = max(.05, cam.location.z); cam.rotation_euler = (q - cam.location).to_track_quat("-Z", "Y").to_euler()
            look.setup_lights(sc, q, yaw); sc.render.filepath = os.path.join(out, f"cu_{v}_{f:03d}.png"); bpy.ops.render.render(write_still=True)
    print("DONE", out)
