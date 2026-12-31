"""Distances round a free bar that leads the hands (25 Dec 2026). Plain numpy: bar_check.py uses it in Blender, the pose
kit uses the same lines without Blender. All in metres; + = free, - = cut in. The bar lies along world X, `c` = its middle."""
import numpy as np
try:
    from . import arc
except ImportError:   # the pose kit loads this file by itself
    import os, sys
    sys.path.append(os.path.dirname(os.path.abspath(__file__))); import arc


def shaft(P, c, r):
    return np.hypot(P[:, 1] - c[1], P[:, 2] - c[2]) - r


def drum(P, c, x0, x1, r):
    """a plate on both ends: a cylinder round the bar from x0 to x1 off the middle"""
    a = np.maximum(x0 - np.abs(P[:, 0] - c[0]), np.abs(P[:, 0] - c[0]) - x1); d = shaft(P, c, r)
    return np.where((a > 0) & (d > 0), np.hypot(a, d), np.maximum(a, d))


def notched(size):
    """a pad with a cut-out in the middle of its upper edge (size = width, length, thickness, width and depth of the cut-out; 29 Dec 2026, preacher bench) as three plain boxes: [(middle, size)]"""
    w, l, t, nw, nl = (float(v) for v in size); s = (w - nw) / 2
    return [([(nw + s) / 2, 0, 0], [s, l, t]), ([-(nw + s) / 2, 0, 0], [s, l, t]), ([0, -nl / 2, 0], [nw, l - nl, t])]


def box(P, M, size):
    if len(size) == 5:
        o = []
        for c, s in notched(size):
            m = np.array(M, float); m[:3, 3] = m[:3, :3] @ np.array(c) + m[:3, 3]; o.append(box(P, m, s))
        return np.minimum.reduce(o)
    q = np.abs((P - M[:3, 3]) @ M[:3, :3]) - np.asarray(size, float) / 2
    return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0)


def bar_points(c, p):
    """points on the bar's axis (shaft and sleeves) and on both faces of the plates; (points, radius to take off)"""
    s = p.get("shaft", 1.31) / 2; e = s + 0.03 + p.get("sleeve", 0.42); t = p.get("plate_t", 0.045); o = []
    ax = np.arange(-e, e + .001, .01); o.append((np.column_stack([ax, 0 * ax, 0 * ax]) + c, np.where(np.abs(ax) < s, p.get("shaft_r", 0.014), 0.025)))
    a = np.radians(np.arange(0, 360, 4)); x = s + 0.035
    for r in p.get("plates", (0.225,)):
        for q in np.linspace(r * .15, r, 9):
            for sx in (-1, 1):
                for x_ in (x, x + t / 2, x + t):
                    o.append((np.column_stack([np.full(len(a), sx * x_), q * np.cos(a), q * np.sin(a)]) + c, np.zeros(len(a))))
        x += t + 0.003
    return np.concatenate([q for q, _ in o]), np.concatenate([r for _, r in o])


def plate_span(p):
    x0 = p.get("shaft", 1.31) / 2 + 0.035; n = len(p.get("plates", (0.225,)))
    return x0, x0 + n * p.get("plate_t", 0.045) + (n - 1) * 0.003, max(p.get("plates", (0.225,)))


def frame(P, part, fingers, c, bar, pads, solids):
    """One frame. part = {"trunk", "head", "hand", "arm", "leg"} -> masks (arm = upper arm and forearm; "hips", "back" = the points that lie on the pad), fingers = {name: indices},
    pads = [(matrix, size)] the body lies on, solids = [(name, matrix, size)] of the bench and rack."""
    c = np.asarray(c, float); d = shaft(P, c, bar.get("shaft_r", 0.014)); d = np.where(np.abs(P[:, 0]) < bar.get("shaft", 1.31) / 2, d, 9.)
    x0, x1, pr = plate_span(bar); pl = drum(P, c, x0, x1, pr); r = {}
    for k in ("trunk", "head", "arm", "leg"):
        r["bar_" + k] = float(d[part[k]].min())
    f = {k: float(d[i].min()) for k, i in fingers.items()}
    r["finger_gap"] = max(f.values()); r["loose"] = max(f, key=f.get); r["finger_in"] = -min(float(d[part["hand"]].min()), min(f.values()))
    r["plate_body"] = float(min(pl[m].min() for k, m in part.items()))
    if pads:
        on = np.min([box(P, M, s) for M, s in pads], 0)
        r["pad_hips"] = float(on[part["hips"]].min()); r["pad_back"] = float(on[part["back"]].min()); r["pad_head"] = float(on[part["head"]].min())
        r["pad_arm"] = float(min(on[part["arm"]].min(), on[part["hand"]].min()))
    q, rr = bar_points(c, bar); worst = (9., "")
    for nm, M, s in solids:
        g = float((box(q, M, s) - rr).min()); worst = min(worst, (g, nm))
    r["bar_rack"], r["rack_part"] = worst
    return r


# ---- a wide pulldown bar on a cable, the athlete seated under it (25 Dec 2026) ----

def capsule(P, a, b, r):
    a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; t = np.clip((P - a) @ d / max(1e-12, d @ d), 0, 1)
    return np.linalg.norm(P - a - t[:, None] * d, axis=1) - r


def cyl(P, M, size):
    """cylinder (radius, length) along its own Y"""
    q = (P - M[:3, 3]) @ M[:3, :3]; a = np.abs(q[:, 1]) - size[1] / 2; d = np.hypot(q[:, 0], q[:, 2]) - size[0]
    return np.where((a > 0) & (d > 0), np.hypot(a, d), np.maximum(a, d))


def lat_line(c, p):
    """the bar's middle line, bent ends too, from the right tip to the left tip"""
    h, o, z = p.get("half", .44), p.get("out", .12), p.get("drop", .09)
    return np.asarray(c, float) + np.array([[-h - o, 0, -z], [-h, 0, 0], [h, 0, 0], [h + o, 0, -z]])


def lat_frame(P, part, fingers, c, bar, eye, wheel, cable_r, things):
    """One frame. eye = height of the cable's lower end over the bar, wheel = its upper end, things = [(name, role, shape,
    matrix, size)] of the fixed machine; role "pad" = the seat, "thigh" = the thigh pad, "" = frame."""
    L = lat_line(c, bar); rad = bar.get("r", .016); own = bar["type"] in arc.SHAPES; d = handle_gap(P, c, bar) if own else np.min([capsule(P, a, b, rad) for a, b in zip(L, L[1:])], 0); r = {}
    if own: L = np.array([q for a, b, _, _ in handle_parts(c, bar) for q in (a, b)])   # a close handle: its own rods
    body = part["trunk"] | part["head"] | part["arm"] | part["leg"] | part["hand"]; seated = part["trunk"] | part["leg"]
    for k in ("trunk", "head", "arm", "leg"):
        r["bar_" + k] = float(d[part[k]].min())
    f = {k: float(d[i].min()) for k, i in fingers.items()}
    r["finger_gap"] = max(f.values()); r["loose"] = max(f, key=f.get); r["finger_in"] = -min(float(d[part["hand"]].min()), min(f.values()))
    lo = np.asarray(c, float) + [0, 0, eye]; w = capsule(P, lo, wheel, cable_r)
    r["cable_head"] = float(w[part["head"]].min()); r["cable_body"] = float(w[body].min()); r["cable_tilt"] = float(np.hypot(*(np.asarray(wheel) - lo)[:2]))
    line = np.concatenate([a + (b - a) * np.linspace(0, 1, 60)[:, None] for a, b in zip(L, L[1:])]); far = (9., ""); near = (9., "")
    for nm, role, shape, M, s in things:
        g = {"box": box, "cyl": cyl}[shape]; near = min(near, (float(g(line, M, s).min()) - rad, nm)); q = g(P, M, s)
        if role == "pad": r["seat"] = float(q[seated].min())
        elif role == "thigh": r["thigh"] = float(q[part["leg"]].min()); r["thigh_trunk"] = float(q[part["trunk"]].min())
        else: far = min(far, (float(q[body].min()), nm))
    r["bar_machine"], r["machine_part"] = near; r["frame_body"], r["frame_part"] = far
    return r


def lat_checks(rows, start, end):
    """(name, value, good) for the whole clip; start, end = the frames of the two poses"""
    mx = lambda k: max(r[k] for r in rows); mn = lambda k: min(r[k] for r in rows); two = lambda k: (round(mn(k), 4), round(mx(k), 4))
    rise = max(abs(r["rise"] - (rows[start]["bar"][2] - r["bar"][2])) for r in rows); t = rows[end]["bar_trunk"]
    return [("bar to the upper chest in pose end (m)", t, -.002 < t < .006), ("bar to the trunk, nearest on any frame (m)", mn("bar_trunk"), mn("bar_trunk") > -.002),
            ("bar to the head, nearest (m)", mn("bar_head"), mn("bar_head") > .05), ("bar to arm and leg, nearest (m)", min(mn("bar_arm"), mn("bar_leg")), min(mn("bar_arm"), mn("bar_leg")) > .005),
            ("bar to the machine, nearest (m)", mn("bar_machine"), mn("bar_machine") > .05), ("hips and thighs to the seat, least / most (m)", two("seat"), -.008 < mn("seat") and mx("seat") < .002),
            ("thighs to the thigh pad, least / most (m)", two("thigh"), -.008 < mn("thigh") and mx("thigh") < .002), ("thigh pad to the trunk, nearest (m)", mn("thigh_trunk"), mn("thigh_trunk") > .03),
            ("cable to the head, nearest (m)", mn("cable_head"), mn("cable_head") > .04), ("cable to the body, nearest (m)", mn("cable_body"), mn("cable_body") > .02),
            ("cable off upright, worst (m)", mx("cable_tilt"), mx("cable_tilt") < .002), ("frame to the body, nearest (m)", mn("frame_body"), mn("frame_body") > .03),
            ("plates rise as much as the bar goes down, worst (m)", rise, rise < .001), ("way of the bar and plates (m)", mx("rise"), mx("rise") > .4)]


# a pulldown with the close handle (26 Dec 2026): lat_checks stay as they are, these come on top. Limits set from coaching knowledge before any measuring.
DOWNS = {"close_pulldown": dict(start=(5, 20), end=(90, 145), out=(-.05, .10), hands=(.03, .10))}


def close_frame(P, F, part, sets, joints, bar, c):
    """what the close handle adds to lat_frame; sets = arm_sets per side, joints = {side: (shoulder, elbow, wrist, hand)}"""
    N = normals(P, F); g = handle_gap(P, c, bar, False); r = {k: min(small_gap(P, N, *v[k]) for v in sets.values()) for k in ("arm_trunk", "fore_upper")}; r["hand_rods"] = float(g[part["hand"]].min())
    r["hand_trunk"] = min(small_gap(P, N, np.where(part["hand"] & ((1 if s == "L" else -1) * P[:, 0] > 0))[0][::3], v["arm_trunk"][1]) for s, v in sets.items()); r["hand_mid"] = float(np.abs(P[part["hand"], 0]).min())
    for s, q in joints.items():
        S, E, W, H = (np.asarray(v, float) for v in q); m = 1 if s == "L" else -1; u, v = (E - S) / np.linalg.norm(E - S), (W - E) / np.linalg.norm(W - E)
        r["bend_" + s] = float(np.degrees(np.arccos(np.clip(u @ v, -1, 1)))); r["el_out_" + s] = float(m * (E[0] - S[0])); r["hand_out_" + s] = float(m * H[0]); r["el_down_" + s] = float(S[2] - E[2])
    return r


def close_checks(rows, start, end, move):
    L = DOWNS[move]; A, Z = rows[start], rows[end]; s = [x for x in "LR" if "bend_" + x in A]; at = lambda k, r: [round(r[k + x], 3) for x in s]; ok = lambda v, lo, hi: all(lo < x < hi for x in v); mn = lambda k: min(r[k] for r in rows)
    return [("arms nearly straight at the top, elbow bend (deg)", at("bend_", A), ok(at("bend_", A), *L["start"])), ("elbows well bent at the chest (deg)", at("bend_", Z), ok(at("bend_", Z), *L["end"])), ("elbows close to the sides at the chest, outside the shoulder joint (m)", at("el_out_", Z), ok(at("el_out_", Z), *L["out"])),
            ("elbows down at the chest, under the shoulder joint (m)", at("el_down_", Z), ok(at("el_down_", Z), .12, .4)), ("hands close together, from the middle (m)", at("hand_out_", Z), ok(at("hand_out_", Z), *L["hands"])), ("hands off each other: to the middle line (m)", mn("hand_mid"), mn("hand_mid") > .002),
            ("hands to the rods of the handle, nearest (m)", mn("hand_rods"), mn("hand_rods") > .002), ("hands to the trunk, nearest (m)", mn("hand_trunk"), mn("hand_trunk") > -.004),
            ("arm pressed into the trunk, deepest (m)", mn("arm_trunk"), mn("arm_trunk") > -.012), ("forearm pressed into the upper arm, deepest (m)", mn("fore_upper"), mn("fore_upper") > -.030)]


# ---- a bar that lies on the back and is carried, the athlete squats (25 Dec 2026) ----

def normals(P, F):
    """outward direction of the skin at every point; F = the four-cornered faces, (n, 4)"""
    N = np.zeros_like(P); n = np.cross(P[F[:, 2]] - P[F[:, 0]], P[F[:, 3]] - P[F[:, 1]])
    for i in range(4):
        np.add.at(N, F[:, i], n)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)


def dense(V, B):
    """corners, edge middles and middles of the faces B, so that the points lie about 1 cm apart"""
    q = V[B]; return np.concatenate([q.mean(1)] + [(q[:, i] + q[:, (i + 1) % 4]) / 2 for i in range(4)] + [q[:, i] for i in range(4)])


def folds(rest, F, top, far=.06):
    """the parts of the left half that meet in a deep squat: {name: (points A, faces B)}. top = the bone each
    point belongs to. Points of A nearer than `far` to B in the rest pose do not count: there the skin itself folds."""
    top = np.asarray(top); on = lambda p: np.char.startswith(top.astype(str), p) & (rest[:, 0] >= -1e-6); thigh, calf = on("upperleg"), on("lowerleg")
    trunk = (np.char.startswith(top.astype(str), "spine") | on("breast") | on("root") | on("pelvis")) & (rest[:, 0] >= -1e-6) & (rest[:, 1] < -.03)
    B = F[thigh[F].all(1)]; Q = dense(rest, B); out = {}
    for k, m in (("calf_thigh", calf), ("belly_thigh", trunk)):
        A = np.where(m)[0]; out[k] = (A[np.linalg.norm(rest[A][:, None] - Q[None], axis=2).min(1) > far], B)
    return out


def self_gap(P, N, A, B):
    """body part A against part B of the same body: + = free, - = pressed in (height of A's points over the skin of B)"""
    Q, M = dense(P, B), dense(N, B); M = M / np.maximum(np.linalg.norm(M, axis=1, keepdims=True), 1e-9)
    d = np.linalg.norm(P[A][:, None] - Q[None], axis=2); j = d.argmin(1); m = d[np.arange(len(A)), j]
    h = ((P[A] - Q[j]) * M[j]).sum(1); side = np.sqrt(np.maximum(m ** 2 - h ** 2, 0))
    return float(np.where(side < .010, h, m).min())   # right over the skin; past its rim the height says nothing


def carry_frame(P, F, foot, folds, c, hip, knee, ankle, toe):
    """One frame, left side. foot = its points, folds = folds(), hip / knee / ankle = joints, toe = degrees the foot is turned out."""
    q = P[foot]; a = np.radians(toe); fwd = np.array([np.sin(a), -np.cos(a), 0]); y = (q - ankle) @ fwd; hip, knee, ankle = (np.asarray(v, float) for v in (hip, knee, ankle))
    N = normals(P, F); w = knee - ankle
    r = {"bar_foot": float(c[1] - (q[:, 1].min() + q[:, 1].max()) / 2), "heel": float(q[y < 0][:, 2].min()), "ball": float(q[y > .08][:, 2].min()),
         "hip_under_knee": float(knee[2] - hip[2]), "knee_out": float(np.degrees(np.arctan2(w[0], -w[1])) - toe)}
    r.update({k: self_gap(P, N, *v) for k, v in folds.items()})
    return r


def carry_checks(rows, start, end):
    """(name, value, good) for the whole clip; start, end = the frames of the two poses"""
    mx = lambda k: max(r[k] for r in rows); mn = lambda k: min(r[k] for r in rows); two = lambda k: (round(mn(k), 4), round(mx(k), 4))
    foot = max(abs(mn("bar_foot")), abs(mx("bar_foot"))); limb = min(mn("bar_arm"), mn("bar_leg")); low = max(range(len(rows)), key=lambda i: rows[i]["hip_under_knee"])
    way = rows[start]["bar"][2] - rows[end]["bar"][2]; bent = [r for r in rows if r["hip_under_knee"] > -.35]
    return [("bar on the upper back, least / most on any frame (m)", two("bar_trunk"), -.006 < mn("bar_trunk") and mx("bar_trunk") < .002),
            ("bar over the middle of the foot, worst on any frame (m)", foot, foot < .005), ("bar to the neck and head, nearest (m)", mn("bar_head"), mn("bar_head") > .025),
            ("bar to arm and leg, nearest (m)", limb, limb > .002), ("plates to the body, nearest (m)", mn("plate_body"), mn("plate_body") > .05),
            ("skin of the heel to the floor, least / most (m)", two("heel"), -.004 < mn("heel") and mx("heel") < .002), ("skin of the ball of the foot to the floor, least / most (m)", two("ball"), -.004 < mn("ball") and mx("ball") < .002),
            ("hip joint under the knee joint at the bottom (m)", rows[end]["hip_under_knee"], .01 < rows[end]["hip_under_knee"] < .06), ("frame of the deepest point is in the stop at the bottom (m deeper)", rows[low]["hip_under_knee"] - rows[end]["hip_under_knee"], rows[low]["hip_under_knee"] - rows[end]["hip_under_knee"] < .001),
            ("knees off the toe line while bent, worst (deg)", max(abs(r["knee_out"]) for r in bent), max(abs(r["knee_out"]) for r in bent) < 8),
            # soft skin is pressed together in both folds (the drawn skin does not give way, so it shows as an overlap); the limit is
            # less than half a calf and half a thigh, so nothing can come out on the other side
            ("calf and thigh pressed together, deepest (m)", mn("calf_thigh"), mn("calf_thigh") > -.050), ("belly and thigh pressed together, deepest (m)", mn("belly_thigh"), mn("belly_thigh") > -.065),
            ("way of the bar (m)", way, way > .4)]


# ---- squats that hold the weight in FRONT (26 Dec 2026): it is a fixed point of the trunk, like the bar on the back. Limits from coaching knowledge, set before measuring:
# trunk = weight against the chest or shoulders (m); foot = weight against the middle of the foot (m, - = in front): a front bar stands over it, a dumbbell at the chest hangs in
# front of it because half the dumbbell and the chest lie between; hip = hip joint under the knee joint at the bottom (m); lean = trunk at the bottom (deg), more upright than with the bar on the back
SQUATS = {"goblet": dict(trunk=(-.006, .004), foot=(-.20, -.04), wrist=65, hip=(.01, .07), lean=(12, 34)), "front_squat": dict(trunk=(-.006, .002), foot=(-.005, .005), wrist=42, hip=(.01, .07), lean=(12, 36))}


# the same with the bar on the BACK (26 Dec 2026), held as in the approved back squat; back = True. press = arm against the trunk (m): the arms are those of the back squat, which itself measures -.0166 (see the bar lunges)
# sumo: wide stance, toes far out, trunk more upright. box: he sits back to a box: shin = lower leg off upright at the bottom (deg), seat = shorts against the top of the box at the bottom (m)
SQUATS["sumo"] = dict(trunk=(-.006, .002), foot=(-.005, .005), wrist=42, hip=(-.02, .06), lean=(10, 34), back=True, press=-.020, turn=(35, 42), wide=.60)
SQUATS["smith_squat"] = dict(trunk=(-.006, .002), foot=(.04, .10), wrist=42, hip=(.01, .06), lean=(10, 36), back=True, press=-.020)   # 27 Dec 2026: the feet stand a little in front of the bar
SQUATS["box"] = dict(trunk=(-.006, .002), foot=(-.005, .005), wrist=42, hip=(-.05, .04), lean=(30, 50), back=True, press=-.020, shin=18, seat=(-.004, .003))


def box_seat(P, rest, trunk, leg, M, size, hem):
    """seat and legs against the box: the shorts stand off the skin (8.5 mm at the waist, more toward the hem at height `hem` of the rest pose). seat = trunk and thighs, calf = lower legs and feet"""
    z = rest[:, 2]; off = np.where((z > hem - .01) & (z < 1.103), .0085 + .016 * np.clip((1.008 - z) / (1.008 - hem), 0, 1) ** .8, 0); d = box(P, M, size) - off; low = leg & (z < .50)
    return {"seat": float(d[(trunk | leg) & ~low].min()), "calf_box": float(d[low].min())}


def goblet_frame(P, part, fingers, M):
    """One dumbbell that stands upright at the chest, both hands under its top plate. M = its matrix"""
    d = weight(P, np.asarray(M, float)); r = {"bar_" + k: float(d[part[k]].min()) for k in ("trunk", "head", "arm", "leg")}; f = {k: float(d[i].min()) for k, i in fingers.items()}
    r["finger_gap"] = max(f.values()); r["loose"] = max(f, key=f.get); r["finger_in"] = -min(float(d[part["hand"]].min()), min(f.values())); return r


def squat_checks(rows, start, end, jump, up, down, move):
    """(name, value, good); numbers from goblet_frame or frame, carry_frame, trunk_lean and the arm sets. start = standing, end = bottom"""
    mx = lambda k: max(r[k] for r in rows); mn = lambda k: min(r[k] for r in rows); two = lambda k: (round(mn(k), 4), round(mx(k), 4)); Q = SQUATS[move]; Z = rows[end]
    way = rows[start]["bar"][2] - Z["bar"][2]; bent = [r for r in rows if r["hip_under_knee"] > -.35]; low = max(r["hip_under_knee"] for r in rows) - Z["hip_under_knee"]; y = [r["bar"][1] for r in rows]
    more = []
    if Q.get("back"):
        more = [("plates to the body, nearest (m)", mn("plate_body"), mn("plate_body") > .05)]
        if "turn" in Q: more += [("toes turned out (deg)", Z["toe"], Q["turn"][0] <= Z["toe"] <= Q["turn"][1]), ("stance, ankle to ankle (m)", Z["stance"], Z["stance"] > Q["wide"])]
        if "shin" in Q: more += [("shin off upright at the bottom (deg)", Z["shin"], Z["shin"] < Q["shin"])]
        if "seat" in Q: more += [("seat on the box at the bottom (m)", Z["seat"], Q["seat"][0] < Z["seat"] < Q["seat"][1]), ("seat never deeper in the box (m)", mn("seat"), mn("seat") > Q["seat"][0]), ("lower legs to the box, nearest (m)", mn("calf_box"), mn("calf_box") > .02)]
    return more + [("weight on the chest or shoulders, least / most on any frame (m)", two("bar_trunk"), Q["trunk"][0] < mn("bar_trunk") and mx("bar_trunk") < Q["trunk"][1]), ("weight to the neck and head, nearest (m)", mn("bar_head"), mn("bar_head") > .015),
            ("weight to the arms, nearest (m)", mn("bar_arm"), mn("bar_arm") > .002), ("weight to the legs, nearest (m)", mn("bar_leg"), mn("bar_leg") > .01),
            ("weight against the middle of the foot, - = in front, least / most (m)", two("bar_foot"), Q["foot"][0] < mn("bar_foot") and mx("bar_foot") < Q["foot"][1]), ("weight goes straight up and down, forward and back in all (m)", max(y) - min(y), max(y) - min(y) < .005), ("way of the weight (m)", way, way > .4),
            ("hip joint under the knee joint at the bottom (m)", Z["hip_under_knee"], Q["hip"][0] < Z["hip_under_knee"] < Q["hip"][1]), ("deepest point is in the stop at the bottom (m deeper)", low, low < .001),
            ("trunk at the bottom, lean (deg)", Z["lean"], Q["lean"][0] < Z["lean"] < Q["lean"][1]), ("trunk standing, off upright (deg)", rows[start]["lean"], -4 < rows[start]["lean"] < 10), ("knees off the toe line while bent, worst (deg)", max(abs(r["knee_out"]) for r in bent), max(abs(r["knee_out"]) for r in bent) < 8),
            ("calf and thigh pressed together, deepest (m)", mn("calf_thigh"), mn("calf_thigh") > -.050), ("belly and thigh pressed together, deepest (m)", mn("belly_thigh"), mn("belly_thigh") > -.065),
            ("arm pressed into the trunk, deepest (m)", mn("arm_trunk"), mn("arm_trunk") > Q.get("press", -.012)), ("forearm pressed into the upper arm, deepest (m)", mn("fore_upper"), mn("fore_upper") > -.030), ("arms and hands to the legs, nearest (m)", mn("arm_leg"), mn("arm_leg") > .004),
            ("skin of the heel to the floor, least / most (m)", two("heel"), -.004 < mn("heel") and mx("heel") < .002), ("skin of the ball of the foot to the floor, least / most (m)", two("ball"), -.004 < mn("ball") and mx("ball") < .002),
            ("no jump: a skin point's step changes from frame to frame at most (m)", jump, jump < .012), ("lowering is slower than the lift (s)", (up, down), down > up * 1.2)]


def trunk_lean(low, neck):
    d = np.asarray(neck, float) - np.asarray(low, float); return float(np.degrees(np.arctan2(-d[1], d[2])))


# ---- standing curls: a bar or two dumbbells swing round the elbows (25 Dec 2026) ----

DUMBBELL = ((0., .080, .0165), (.070, .082, .026), (.082, .112, .088), (.114, .138, .074), (.138, .162, .030))   # props.dumbbell: from, to (off the middle), radius


TRAP = {}   # {"gap": m between the two handles} when the hands hold one trap bar (27 Dec 2026): weight() then measures props.trap_bar, level, with its middle between the hands


def trap_gap(P, M, handles=True):
    """distance to the rods and plates of the trap bar; M = the matrix of one hand"""
    c = np.array([0., M[1, 3], M[2, 3]]); R_ = .56; a = np.radians(np.arange(0, 361, 60)); H = c + np.column_stack([R_ * np.cos(a), R_ * np.sin(a), 0 * a]); hx = TRAP["gap"] / 2
    o = np.min([capsule(P, H[i], H[i + 1], .016) for i in range(6)], 0); q = P - c; x = np.abs(q[:, 0]); u = np.maximum(R_ + .035 - x, x - R_ - .08); v = np.hypot(q[:, 1], q[:, 2]) - .225
    o = np.minimum(o, np.where((u > 0) & (v > 0), np.hypot(u, v), np.maximum(u, v)))
    for s in (1, -1):
        for y in (.125, -.125): o = np.minimum(o, capsule(P, c + [s * hx, y, 0], c + [s * (R_ - .28 * .125 / .485), y, 0], .014))
        if handles: o = np.minimum(o, capsule(P, c + [s * hx, -.125, 0], c + [s * hx, .125, 0], .0165))
    return o


def weight(P, M, parts=None):
    """distance to a dumbbell; M = its matrix, the handle along its own X; parts = None (all), "plates" (all but the handle) or a list as DUMBBELL"""
    if TRAP and (parts is None or isinstance(parts, str)):
        return trap_gap(P, M, parts is None)
    parts = DUMBBELL if parts is None else DUMBBELL[1:] if isinstance(parts, str) else parts
    q = (P - M[:3, 3]) @ M[:3, :3]; a = np.abs(q[:, 0]); d = np.hypot(q[:, 1], q[:, 2]); o = np.full(len(P), 9.)
    for x0, x1, r in parts:
        u = np.maximum(x0 - a, a - x1) if x0 else a - x1; v = d - r; o = np.minimum(o, np.where((u > 0) & (v > 0), np.hypot(u, v), np.maximum(u, v)))
    return o


def weight_points(M):
    a = np.radians(np.arange(0, 360, 10)); o = []
    for x0, x1, r in DUMBBELL:
        for x in np.linspace(x0, x1, 3):
            for k in (r, r * .5):
                for s in (1, -1): o.append(np.column_stack([np.full(len(a), s * x), k * np.cos(a), k * np.sin(a)]))
    return np.concatenate(o) @ M[:3, :3].T + M[:3, 3]


def arm_sets(rest, F, top, s="L"):
    """parts of one arm that may touch the body or fold on themselves: {name: (points A, faces B)}; top = the bone of each point"""
    top = np.asarray(top).astype(str); m = 1 if s == "L" else -1; own = m * rest[:, 0] > 1e-6; on = lambda *p: np.any([np.char.startswith(top, q) for q in p], 0)
    trunk = on("spine", "breast", "root", "pelvis"); near = m * rest[:, 0] >= -.02; up = on("upperarm") & own; low = on("lowerarm") & own
    B = F[(trunk & near)[F].all(1)]; C = F[up[F].all(1)]; Q = dense(rest, C); A = np.where(low)[0]
    return {"arm_trunk": (np.where(on("upperarm02", "lowerarm") & own)[0][::3], B), "fore_upper": (A[np.linalg.norm(rest[A][:, None] - Q[None], axis=2).min(1) > .05][::2], C)}


def small_gap(P, N, A, B):
    """self_gap point by point (little memory; many faces)"""
    Q, M = dense(P, B), dense(N, B); M = M / np.maximum(np.linalg.norm(M, axis=1, keepdims=True), 1e-9); o = 9.
    for i in A:
        v = P[i] - Q; d = (v * v).sum(1); k = d.argmin(); h = float(v[k] @ M[k]); o = min(o, h if d[k] - h * h < 1e-4 else float(np.sqrt(d[k])))
    return o


def curl_frame(P, F, part, fingers, foot, ankle, toe, sets, joints, bar=None, c=None, weights=None):
    """One frame. bar + c = a barbell and its middle, or weights = {"L": matrix, "R": matrix} of the dumbbells. fingers = {name: points} (dumbbells:
    {side: {name: points}}), sets = {side: arm_sets()}, joints = {side: (shoulder, elbow, wrist, hand centre)}, foot / ankle / toe = left foot."""
    if bar:
        r = frame(P, part, fingers, c, bar, [], [])
        if bar["type"] == "ez_curl":   # its own bent line in place of the straight one; plates and sleeves as they are
            d = handle_gap(P, c, bar); g = handle_gap(P, c, bar, True); f = {k: float(g[i].min()) for k, i in fingers.items()}
            r.update({"bar_" + k: float(d[part[k]].min()) for k in ("trunk", "head", "arm", "leg")}); r["finger_gap"] = max(f.values()); r["loose"] = max(f, key=f.get); r["finger_in"] = -float(d[part["hand"]].min())
    else:
        r = {k: 9. for k in ("bar_trunk", "bar_head", "bar_arm", "bar_leg", "plate_body", "two_weights")}; r["finger_gap"] = -9.; r["finger_in"] = -9.
        for s, M in weights.items():
            M = np.asarray(M, float); d = weight(P, M); e = weight(P, M, "plates")
            for k in ("trunk", "head", "leg"): r["bar_" + k] = min(r["bar_" + k], float(d[part[k]].min()))
            r["bar_arm"] = min(r["bar_arm"], float(e[part["arm"]].min())); r["plate_body"] = min(r["plate_body"], float(e[part["hand"]].min()))   # plates to forearms, plates to fists
            q = (P - M[:3, 3]) @ M[:3, :3]; h = np.hypot(q[:, 1], q[:, 2]) - DUMBBELL[0][2]; h = np.where(np.abs(q[:, 0]) < DUMBBELL[1][0], h, 9.)
            f = {k: float(h[i].min()) for k, i in fingers[s].items()}; w = max(f, key=f.get)
            if f[w] > r["finger_gap"]: r["finger_gap"], r["loose"] = f[w], w + s
            r["finger_in"] = max(r["finger_in"], -min(f.values()), -float(h[part["hand"]].min()))
        if len(weights) == 2: r["two_weights"] = 9. if TRAP else float(weight(weight_points(np.asarray(weights["L"], float)), np.asarray(weights["R"], float)).min())
    N = normals(P, F)
    for k in ("arm_trunk", "fore_upper"): r[k] = min(small_gap(P, N, *v[k]) for v in sets.values())
    q = P[foot]; a = np.radians(toe); y = (q - np.asarray(ankle, float)) @ np.array([np.sin(a), -np.cos(a), 0]); r["heel"] = float(q[y < 0][:, 2].min()); r["ball"] = float(q[y > .08][:, 2].min()) if (y > .08).any() else 9.   # on the knees the foot points back
    for s, v in joints.items():
        S, E, W, H = (np.asarray(x, float) for x in v); m = 1 if s == "L" else -1
        r["el_fwd_" + s], r["el_out_" + s] = float(S[1] - E[1]), float(m * (E[0] - S[0])); r["radius_" + s] = float(np.hypot(*(H - E)[1:])); r["reach_" + s] = float(np.linalg.norm(H - E)); r["hand_up_" + s] = float(H[2] - S[2])
        r["el_up_" + s], r["hand_fwd_" + s], r["hand_out_" + s] = float(E[2] - S[2]), float(S[1] - H[1]), float(m * (H[0] - S[0])); r["fore_off_" + s] = float(np.degrees(np.arccos(min(1, abs(W[2] - E[2]) / np.linalg.norm(W - E)))))
        u, f = (E - S) / np.linalg.norm(E - S), (W - E) / np.linalg.norm(W - E); r["bend_" + s] = float(np.degrees(np.arccos(np.clip(u @ f, -1, 1)))); r["hand_past_" + s] = float(-m * H[0])
    return r


# curls whose hand or trunk does not stay as in a standing curl (26 Dec 2026, recipe "check": {"curl": name}); limits set before measuring. top = hand over the shoulder joint, fwd / side = the elbow moves
# at most, out = elbow out from the shoulder joint, arc = the distance that must not change ("reach_" = in space), upright = upper arm off upright at the start (deg, at most), across = hand past the middle of the body at the top (m, at least)
CURL_KINDS = {"cross": dict(top=(-.20, .02), fwd=.12, side=.05, out=(-.04, .09), arc="reach_", across=0.),
              "incline": dict(fwd=.05, upright=8),
              # preacher bench (27 Dec 2026): the upper arms lie on a sloped pad, only the elbows bend; the hand ends over the elbow or a little nearer. slope = upper arm off upright (deg)
              "preacher": dict(top=(-.05, .20), fwd=.03, side=.03, out=(-.03, .09), slope=(35, 62)),
              # spider curl (27 Dec 2026): chest down on a sloped bench, on the toes; the upper arms hang straight down and stay there, the hand ends under or before the shoulder
              "spider": dict(fwd=.03, side=.03, upright=9, toes=True),
              # drag curl (27 Dec 2026): the elbows go back, the bar goes up along the body. touch = bar in the skin at most, close = bar off the skin of thighs and trunk on any frame at most (the shorts fill up to 0.022), back = elbow goes back at least
              "drag": dict(top=(-.24, -.08), fwd=.35, side=.05, out=(-.03, .10), arc=None, touch=-.002, close=.03, back=.12)}


def wrist_frame(P, F, part, joints):
    """Wrist curl, sitting, forearms on the thighs (27 Dec 2026): flex = the hand over (+) or under (-) the line of the forearm (deg, wrist to grip, seen from the side), wr_fwd / wr_up = the wrist,
    lie_elbow / lie_knee = the skin of the two halves of the left forearm to the thigh under it"""
    r = {}
    for s, v in joints.items():
        S, E, W, H = (np.asarray(x, float) for x in v); a = lambda q: np.degrees(np.arctan2(q[2], -q[1])); r["flex_" + s] = float(a(H - W) - a(W - E)); r["wr_fwd_" + s], r["wr_up_" + s] = float(-W[1]), float(W[2])
    S, E, W, H = (np.asarray(x, float) for x in joints["L"]); u = (W - E) / np.linalg.norm(W - E); t = (P - E) @ u / np.linalg.norm(W - E); far = np.linalg.norm(P - E - np.outer((P - E) @ u, u), axis=1)
    fore = part["arm"] & (far < .075)
    for k, a, z in (("lie_elbow", .02, .5), ("lie_knee", .5, .98)): r[k] = arm_leg(P, F, fore & (t > a) & (t < z), part["leg"])
    return r


def wrist_checks(rows, start, end, jump, up, down, bar=True, sides="LR", cloth=.022, back=False, **_):
    """limits set before measuring: only the wrists move, 60 to 125 deg in all, from clearly under the line of the forearm to clearly over it; the forearms lie on the thighs (the shorts are up to 0.022 thick)"""
    mx = lambda k: max(r[k] for r in rows); mn = lambda k: min(r[k] for r in rows); two = lambda k: (round(mn(k), 4), round(mx(k), 4)); s = [x for x in sides if "flex_" + x in rows[0]]; w = "bar" if bar else "dumbbell"
    span = lambda *k: max(mx(q + x) - mn(q + x) for q in k for x in s); lo, hi = (rows[f]["flex_L"] for f in (start, end)); all_ = hi - lo; lie = min(mn("lie_elbow"), mn("lie_knee"))
    C = [(w + " to the trunk, nearest (m)", mn("bar_trunk"), mn("bar_trunk") > .005), (w + " to the legs, nearest (m)", mn("bar_leg"), mn("bar_leg") > .008), (w + " to the head, nearest (m)", mn("bar_head"), mn("bar_head") > .05), (w + (" to the arms, nearest (m)" if bar else " plates to the forearms, nearest (m)"), mn("bar_arm"), mn("bar_arm") > .002),
         ("plates to the body, nearest (m)" if bar else "plates to the fists, nearest (m)", mn("plate_body"), mn("plate_body") > 0)]
    if not bar and mn("two_weights") < 9: C.append(("dumbbell to dumbbell, nearest (m)", mn("two_weights"), mn("two_weights") > .01))
    return C + [("the hand turns at the wrist in all (deg)", all_, 60 < all_ < 125), ("hand under the line of the forearm at the start, over it at the top (deg)", (round(lo, 1), round(hi, 1)), lo < -15 and hi > 15), ("elbow keeps its place, moves at most (m)", span("el_fwd_", "el_out_", "el_up_"), span("el_fwd_", "el_out_", "el_up_") < .006),
                ("wrist keeps its place, moves at most (m)", span("wr_fwd_", "wr_up_"), span("wr_fwd_", "wr_up_") < .006), ("forearm on the thigh, deepest (m)", lie, lie > -.012), ("forearm on the thigh, both halves near it, farthest (m)", max(mx("lie_elbow"), mx("lie_knee")), max(mx("lie_elbow"), mx("lie_knee")) < cloth),
                ("arm pressed into the trunk, deepest (m)", mn("arm_trunk"), mn("arm_trunk") > -.012), ("forearm pressed into the upper arm, deepest (m)", mn("fore_upper"), mn("fore_upper") > -.030),
                ("skin of the heel to the floor, least / most (m)", two("heel"), -.004 < mn("heel") and mx("heel") < .002), ("skin of the ball of the foot to the floor, least / most (m)", two("ball"), -.004 < mn("ball") and mx("ball") < .002),
                ("no jump: a skin point's step changes from frame to frame at most (m)", jump, jump < .012), ("lowering is slower than the lift (s)", (up, down), down > up * 1.2)]


def curl_checks(rows, start, end, jump, up, down, bar=True, cloth=.022, sides="LR", reach=.008, kind=None):
    """(name, value, good) for the whole clip; start, end = frames of the two poses; jump = biggest change of a skin point's step from one frame
    to the next (m), up / down = seconds of lift and lowering; reach = how much the distance elbow - grip may change (a palm that turns on the way changes it by about 1 cm); sides = the hands that carry a weight and move from start to end"""
    if kind == "wrist": return wrist_checks(rows, start, end, jump, up, down, bar=bar, sides=sides)
    mx = lambda k: max(r[k] for r in rows); mn = lambda k: min(r[k] for r in rows); two = lambda k: (round(mn(k), 4), round(mx(k), 4)); s = [x for x in sides if "bend_" + x in rows[0]]
    span = lambda k: max(mx(k + x) - mn(k + x) for x in s); at = lambda k, f: [round(rows[f][k + x], 4) for x in s]; w = "bar" if bar else "dumbbell"
    lo, hi = max(mn("bend_" + x) for x in s), min(mx("bend_" + x) for x in s); top = [max(r["hand_up_" + x] for r in rows) for x in s]; out = [mn("el_out_" + x) for x in s] + [mx("el_out_" + x) for x in s]
    q = {**dict(top=(-.16, .04), fwd=.08, side=.02, out=(-.01, .09), arc="radius_"), **CURL_KINDS.get(kind, {})}
    C = [(w + " to the trunk, nearest (m)", mn("bar_trunk"), mn("bar_trunk") > q.get("touch", .005)), (w + " to the thighs, skin, nearest (m); the shorts stand off up to 0.02", mn("bar_leg"), mn("bar_leg") > cloth),
         (w + " to the head, nearest (m)", mn("bar_head"), mn("bar_head") > .05), (w + (" to the arms, nearest (m)" if bar else " plates to the forearms, nearest (m)"), mn("bar_arm"), mn("bar_arm") > (.005 if bar else .002)),
         ("plates to the body, nearest (m)" if bar else "plates to the fists, nearest (m)", mn("plate_body"), mn("plate_body") > (.05 if bar else 0))]
    if not bar and mn("two_weights") < 9: C.append(("dumbbell to dumbbell, nearest (m)", mn("two_weights"), mn("two_weights") > .01))
    return C + [("arms nearly straight at the bottom, elbow bend (deg)", lo, 5 < lo < 25), ("arms well bent at the top, elbow bend (deg)", hi, 105 < hi < 145),
                ("hand over the shoulder joint at the top (m)", [round(x, 4) for x in top], all(q["top"][0] < x < q["top"][1] for x in top)),
                ("elbow moves forward in all (m)", span("el_fwd_"), span("el_fwd_") < q["fwd"]), ("elbow moves sideways in all (m)", span("el_out_"), span("el_out_") < q["side"]), ("elbow beside the ribs, out from the shoulder joint, least / most (m)", (round(min(out), 4), round(max(out), 4)), q["out"][0] < min(out) and max(out) < q["out"][1]),
                *([("hand stays on its arc round the elbow, distance changes (m)", span(q["arc"]), span(q["arc"]) < reach)] if q["arc"] else []), ("arm pressed into the trunk, deepest (m)", mn("arm_trunk"), mn("arm_trunk") > -.012), ("forearm pressed into the upper arm, deepest (m)", mn("fore_upper"), mn("fore_upper") > -.030),
                *([("toes on the floor, lowest skin, least / most (m)", two("ball"), -.004 < mn("ball") and mx("ball") < .003)] if q.get("toes") else [("skin of the heel to the floor, least / most (m)", two("heel"), -.004 < mn("heel") and mx("heel") < .002), ("skin of the ball of the foot to the floor, least / most (m)", two("ball"), -.004 < mn("ball") and mx("ball") < .002)]),
                ("no jump: a skin point's step changes from frame to frame at most (m)", jump, jump < .012), ("lowering is slower than the lift (s)", (up, down), down > up * 1.2)] + \
           ([("hand past the middle of the body at the top, least (m)", x, x > q["across"]) for x in [min(max(r["hand_past_" + a] for r in rows) for a in s)]] if "across" in q else []) + \
           ([("BAR STAYS AT THE BODY, off the skin on any frame at most (m)", x, x < q["close"]) for x in [max(min(r["bar_trunk"], r["bar_leg"]) for r in rows)]] + [("elbows go back, least (m)", x, x > q["back"]) for x in [min(rows[start]["el_fwd_" + a] - rows[end]["el_fwd_" + a] for a in s)]] if "close" in q else []) + \
           ([("upper arms hang upright at the start, off by (deg)", x, x < q["upright"]) for x in [max(float(np.degrees(np.arctan2(abs(rows[start]["el_fwd_" + a]), -rows[start]["el_up_" + a]))) for a in s)]] if "upright" in q else []) + \
           ([("upper arms lie at the slope of the pad, off upright, least / most (deg)", (round(min(x), 1), round(max(x), 1)), q["slope"][0] < min(x) and max(x) < q["slope"][1]) for x in [[float(np.degrees(np.arctan2(r["el_fwd_" + a], -r["el_up_" + a]))) for r in rows for a in s]]] if "slope" in q else [])


def seat_frame(P, part, things, weights, held=None):
    """One frame of a free-weight move done sitting (26 Dec 2026, recipe "check": {"seated": true}). things = [(name, role, matrix, size)] of the bench's boxes,
    role "seat" = under the body, "back" = behind it, "arm" = the sloped pad of a preacher bench, under the upper arms; weights = the dumbbells' matrices, or held = (middle, bar) of a bar"""
    r = {}; body = part["trunk"] | part["leg"]; far = 9.; near = 9.; arms = part["arm"] | part["hand"]
    W, thick = bar_points(np.asarray(held[0], float), held[1]) if held else (np.concatenate([weight_points(np.asarray(m, float)) for m in weights]), 0.)
    for _, role, M, s in things:
        q = box(P, M, s); near = min(near, float((box(W, M, s) - thick).min())); r["arm_bench"] = min(r.get("arm_bench", 9.), float(q[part["hand"] if role == "arm" else arms].min()))
        if role == "arm":   # its own y runs up the slope: high = the half at the armpit, low = the half at the elbow
            y = ((P - np.asarray(M, float)[:3, 3]) @ np.asarray(M, float)[:3, :3])[:, 1]; r["arm_high"], r["arm_low"] = (float(q[part["arm"] & h].min()) for h in (y >= 0, y < 0)); r["arm_chest"] = float(q[part["trunk"]].min()); r["arm_leg"] = float(q[part["leg"] | part["head"]].min()); continue
        if role == "back":   # a leaning pad (26 Dec 2026): both halves of the trunk on it, the head just off it, its angle
            y = ((P - np.asarray(M, float)[:3, 3]) @ np.asarray(M, float)[:3, :3])[:, 1]; t = part["trunk"] & (q < .10); m = (y[t].min() + y[t].max()) / 2
            r["back_up"], r["back_low"] = (float(q[t & h].min()) for h in (y >= m, y < m)); r["head_back"] = float(q[part["head"]].min()); r["back_deg"] = float(abs(np.degrees(np.arctan2(M[2, 1], M[1, 1]))))
        if role in ("seat", "back"): r["on_" + role] = float(q[body if role == "seat" else part["trunk"]].min())
        elif role == "chest":   # lies on it face down (26 Dec 2026): chest = the half of the pad toward the head (its own -y), belly = the other half
            y = ((P - np.asarray(M, float)[:3, 3]) @ np.asarray(M, float)[:3, :3])[:, 1]; r["on_chest"], r["on_belly"] = (float(q[part["trunk"] & h].min()) for h in (y < 0, y >= 0)); r["head_pad"] = float(q[part["head"]].min()); r["leg_pad"] = float(q[part["leg"]].min())
        else: far = min(far, float(q[body | part["head"]].min()))
    r["body_frame"], r["weight_bench"] = far, near
    return r


def seat_checks(rows):
    """limits as for the other seated clips, set before measuring"""
    mx = lambda k: max(r[k] for r in rows); mn = lambda k: min(r[k] for r in rows); two = lambda k: (round(mn(k), 4), round(mx(k), 4))
    return [(f"body on the {n}, least / most (m)", two(k), -.012 < mn(k) and mx(k) < .002) for k, n in (("on_seat", "seat"), ("on_back", "back pad"), ("on_chest", "pad: chest"), ("on_belly", "pad: belly"), ("leg_pad", "pad: thighs")) if k in rows[0] and (k != "leg_pad" or mn(k) < 0)] + \
           [("body to the bench's frame, nearest (m)", mn("body_frame"), mn("body_frame") > .01), ("weights to the bench, nearest (m)", mn("weight_bench"), mn("weight_bench") > .02), ("arms and hands to the bench, nearest (m)", mn("arm_bench"), mn("arm_bench") > .005)] + \
           ([("upper arms on the sloped pad, upper half, least / most (m)", two("arm_high"), -.012 < mn("arm_high") and mx("arm_high") < .003), ("elbows at the lower half of the pad (a bent elbow lifts a little), least / most (m)", two("arm_low"), -.012 < mn("arm_low") and mx("arm_low") < .02)] +
             [("chest at the upper edge of the pad, least / most (m)", two("arm_chest"), -.010 < mn("arm_chest") and mx("arm_chest") < .02), ("legs and head to the arm pad, nearest (m)", mn("arm_leg"), mn("arm_leg") > .02)] if "arm_high" in rows[0] else []) + \
           ([("upper back on the pad, least / most (m)", two("back_up"), -.012 < mn("back_up") and mx("back_up") < .002), ("lower back and hips on the pad, least / most (m)", two("back_low"), -.012 < mn("back_low") and mx("back_low") < .002),
             ("skin of the head to the pad (hair between), least / most (m)", two("head_back"), .002 < mn("head_back") and mx("head_back") < .012), ("back pad, degrees from level", mx("back_deg"), 42 <= mn("back_deg") and mx("back_deg") <= 48)] if "back_up" in rows[0] else [])


def post_frame(P, posts, hand, fingers, body, weights):
    """One arm works, the other hand holds a post (26 Dec 2026, parts with the role "post" or "post base"). posts = [(role, shape, matrix, size)], hand / fingers = the
    holding hand's points, body = all other skin, weights = the dumbbells' matrices"""
    r = {"post_body": 9., "post_weight": 9.}; W = np.concatenate([weight_points(np.asarray(m, float)) for m in weights])
    for role, shape, M, size in posts:
        far = cyl if shape == "cyl" else box; r["post_body"] = min(r["post_body"], float(far(P[body], M, size).min())); r["post_weight"] = min(r["post_weight"], float(far(W, M, size).min()))
        if role == "post": q = far(P, M, size); r["post_finger"] = max(float(q[i].min()) for i in fingers.values()); r["post_in"] = -float(q[hand].min())
    return r


def post_checks(rows):
    """limits as for a hand on a bar, set before measuring"""
    mx = lambda k: max(r[k] for r in rows); mn = lambda k: min(r[k] for r in rows)
    return [("holding hand: every finger on the post, worst (m)", mx("post_finger"), mx("post_finger") < .002), ("holding hand: skin inside the post, worst (m)", mx("post_in"), mx("post_in") < .004),
            ("post and base to the rest of the body, nearest (m)", mn("post_body"), mn("post_body") > .03), ("dumbbell to the post, nearest (m)", mn("post_weight"), mn("post_weight") > .10)]


def other_hand_checks(rows, how):
    """One arm works, the right hand is empty (26 Dec 2026, one-arm curls; recipe "check": {"other_hand": "waist" | "hang"}); hand_near / hand_far = free_hands() of that
    side. waist = it rests on the hip, hang = the arm hangs still beside the leg; limits set before measuring"""
    mx = lambda k: max(r[k] for r in rows); mn = lambda k: min(r[k] for r in rows); still = max(mx(k) - mn(k) for k in ("hand_up_R", "hand_fwd_R", "hand_out_R")); C = [("empty hand does not move (m)", still, still < .002)]
    if how == "waist":
        return C + [("empty hand on the hip: no part deeper than (m)", mn("hand_near"), mn("hand_near") > -.003), ("empty hand on the hip: palm and every finger touch, farthest part (m)", mx("hand_far"), mx("hand_far") < .006), ("empty hand: wrist off straight (deg)", mx("wrist_R"), mx("wrist_R") < 60)]
    return C + [("empty hand free of the trunk and thigh, nearest (m)", mn("hand_near"), mn("hand_near") > .01), ("empty arm hangs nearly straight, elbow bend (deg)", mx("bend_R"), 5 < mn("bend_R") and mx("bend_R") < 25), ("empty hand: wrist off straight (deg)", mx("wrist_R"), mx("wrist_R") < 25)]


def alternate_checks(rows):
    """one arm after the other (26 Dec 2026): the resting hand stays down, first the left, then the right; limits set before measuring"""
    h = {s: np.array([r["hand_up_" + s] for r in rows]) for s in "LR"}; low = {s: h[s] - h[s].min() for s in "LR"}; both = float(np.minimum(low["L"], low["R"]).max()); a, b = int(h["L"].argmax()), int(h["R"].argmax()); up = {s: float(low[s].max()) for s in "LR"}
    return [("one arm rests while the other works, both hands off their lowest place by at most (m)", both, both < .005), ("left arm first, then the right (frames of the tops)", (a, b), a < b),
            ("both arms go equally high (m)", (round(up["L"], 4), round(up["R"], 4)), abs(up["L"] - up["R"]) < .003 and up["L"] > .4)]


# ---- standing shoulder moves: raises to the side or the front, presses overhead (25 Dec 2026); the numbers come from curl_frame ----

WRISTS = {"ext_cup_up": 80, "ext_cup": 80, "pull_cup": 80, "ext_cup_stand": 80, "upright": 35, "cable_upright": 35, "bridge": 45, "bridge_one": 45, "thrust_one": 45, "thrust_db": 45, **{k: 100 for k in ("push_up", "deficit_push_up", "wide_push_up", "close_push_up", "knee_push_up", "decline_push_up", "incline_push_up", "diamond_push_up")}}   # push-ups: this number counts from the hand's rest pose, which is itself a few degrees bent; the real angle to the floor is "back" in push_frame (limit 92). wrist off straight, at most (deg), where it is not 25: in an upright row the hands stay level while the forearms point out to the elbows (set before measuring, 26 Dec 2026)


def shoulder_checks(rows, start, end, jump, up, down, move, bar=False, sides="LR", cloth=.022):
    """like curl_checks; move = "lateral", "front" or "press" (recipe field "check": {"move": ...})"""
    mx = lambda k: max(r[k] for r in rows); mn = lambda k: min(r[k] for r in rows); two = lambda k: (round(mn(k), 4), round(mx(k), 4)); s = [x for x in sides if "bend_" + x in rows[0]]
    at = lambda k, f: [round(rows[f][k + x], 4) for x in s]; w = "bar" if bar else "dumbbell"; within = lambda v, a, b: all(a < x < b for x in v); every = lambda k: [mn(k + x) for x in s] + [mx(k + x) for x in s]; rnd = lambda v: [round(x, 4) for x in v]
    C = [(w + " to the trunk, nearest (m)", mn("bar_trunk"), mn("bar_trunk") > (-.002 if bar else .005)), (w + " to the thighs, skin, nearest (m); the shorts stand off up to 0.02", mn("bar_leg"), mn("bar_leg") > cloth),
         (w + " to the head, nearest (m)", mn("bar_head"), mn("bar_head") > (.015 if bar else .03)), (w + (" to the arms, nearest (m)" if bar else " plates to the arms, nearest (m)"), mn("bar_arm"), mn("bar_arm") > .002),
         ("plates to the body, nearest (m)" if bar else "plates to the fists, nearest (m)", mn("plate_body"), mn("plate_body") > (.05 if bar else 0))]
    if not bar and mn("two_weights") < 9: C.append(("dumbbell to dumbbell, nearest (m)", mn("two_weights"), mn("two_weights") > .01))
    if move == "press":
        C += [("hand over the shoulder joint at the start (m)", at("hand_up_", start), within(at("hand_up_", start), *((.08, .14) if bar else (.03, .22)))), ("forearms off upright at the start (deg)", at("fore_off_", start), within(at("fore_off_", start), -1, 12)),
              ("arms nearly straight at the top, elbow bend (deg)", at("bend_", end), within(at("bend_", end), 5, 25)), ("hand over the shoulder joint at the top (m)", at("hand_up_", end), within(at("hand_up_", end), .52, .68)),
              ("weight over the shoulders at the top, forward (m)", at("hand_fwd_", end), within(at("hand_fwd_", end), -.05, .05)), ("elbows never behind the shoulder joint (m)", rnd(every("el_fwd_")), min(every("el_fwd_")) > -.03)]
        if bar: C += [("bar close in front of the neck at the start, forward of the shoulder joint (m)", at("hand_fwd_", start), within(at("hand_fwd_", start), .12, .16)),   # this body's forearms are long: with the bar on the chest they cannot stand upright, so it starts at chin height
                      ("bar goes up past the face, further forward than at the start by at most (m)", max(mx("hand_fwd_" + x) - y for x, y in zip(s, at("hand_fwd_", start))), max(mx("hand_fwd_" + x) - y for x, y in zip(s, at("hand_fwd_", start))) < .05)]
    elif move == "ext_up":   # standing triceps extension over the head (27 Dec 2026): starts with the arms up, only the elbows bend; the limits of the sitting one (BENCHES["ext_bar_up"])
        up, down = down, up; still = max(max(mx(k + x) - mn(k + x) for x in s) for k in ("el_fwd_", "el_up_", "el_out_"))
        C += [("ONLY THE ELBOW MOVES: elbow against the shoulder joint, moves at most (m)", still, still < .010), ("upper arms point up, elbow over the shoulder joint, least (m)", min(mn("el_up_" + x) for x in s), min(mn("el_up_" + x) for x in s) > .22),
              ("arms nearly straight at the top, elbow bend (deg)", at("bend_", start), within(at("bend_", start), 5, 20)), ("elbows well bent at the bottom (deg)", at("bend_", end), within(at("bend_", end), 100, 140)),
              ("hands behind the shoulder joint at the bottom, forward (m)", at("hand_fwd_", end), within(at("hand_fwd_", end), -.36, -.14)), (w + " close to the head at the bottom (m)", rows[end]["bar_head"], rows[end]["bar_head"] < .21)]
    elif move == "upright":   # upright row (26 Dec 2026): the elbows lead, the weight goes up close to the body to the chest. Limits set before measuring
        close = max(min(r["bar_trunk"], r["bar_leg"]) for r in rows); lead = min(r["el_up_" + x] - r["hand_up_" + x] for r in rows for x in s)
        C += [("arms long at the start, elbow bend (deg)", at("bend_", start), within(at("bend_", start), 4, 25)), ("hand against the shoulder joint at the start, up (m)", at("hand_up_", start), within(at("hand_up_", start), -.70, -.52)),
              ("weight at chest height at the top, hand against the shoulder joint, up (m)", at("hand_up_", end), within(at("hand_up_", end), -.17, -.04)), ("elbows about shoulder height at the top, up (m)", at("el_up_", end), within(at("el_up_", end), -.09, .05)),
              ("elbows out to the side at the top (m)", at("el_out_", end), min(at("el_out_", end)) > .17), ("elbows stay over the hands on every frame, least (m)", lead, lead > .04), ("weight stays close to the body, farthest (m)", close, close < .07)]
    else:
        far = "hand_out_" if move == "lateral" else "hand_fwd_"; high = .05 if move == "lateral" else .15   # front: up to about 10 cm over the shoulder joint (expert-*.jsonl 086, 27 Dec 2026)
        C += [("elbow bend stays small and even, all frames (deg)", rnd(every("bend_")), within(every("bend_"), 5, 28) and max(mx("bend_" + x) - mn("bend_" + x) for x in s) < 10), ("hand against the shoulder joint at the top, up (m)", at("hand_up_", end), within(at("hand_up_", end), -.07, high)),
              (f"hand never higher than at the shoulder joint + {round(high * 100)} cm (m)", max(mx("hand_up_" + x) for x in s), max(mx("hand_up_" + x) for x in s) < high), ("arm goes out to the " + ("side" if move == "lateral" else "front") + " (m)", at(far, end), min(at(far, end)) > .45),
              ("elbow not under the hand at the top (m)", [round(a - b, 4) for a, b in zip(at("el_up_", end), at("hand_up_", end))], min(a - b for a, b in zip(at("el_up_", end), at("hand_up_", end))) > -.03)]
    return C + [("arm pressed into the trunk, deepest (m)", mn("arm_trunk"), mn("arm_trunk") > -.012), ("forearm pressed into the upper arm, deepest (m)", mn("fore_upper"), mn("fore_upper") > -.030),
                ("skin of the heel to the floor, least / most (m)", two("heel"), -.004 < mn("heel") and mx("heel") < .002), ("skin of the ball of the foot to the floor, least / most (m)", two("ball"), -.004 < mn("ball") and mx("ball") < .002),
                ("no jump: a skin point's step changes from frame to frame at most (m)", jump, jump < .012), ("lowering is slower than the lift (s)", (up, down), down > up * 1.2)]


# ---- the hip hinge: deadlifts and bent-over rows with a free bar (25 Dec 2026); numbers from curl_frame, carry_frame and hinge_frame ----

# what differs per move: row = trunk lean (deg), place of the bar along the trunk at the top (0 hips, 1 neck), elbow outside the shoulder at most (m);
# hang (starts standing, never touches the floor) = trunk lean at the bottom (deg), knee bend at most and its change (deg), bar against the knee joint at the bottom (m), bar to the skin at most (m), hips back at least (m)
ROWS = {"row": ((40, 75), (.32, .58), 9.), "row_floor": ((75, 92), (.45, .70), 9.), "row_belly": ((40, 52), (.14, .34), .10)}
HANGS = {"romanian": ((65, 82), 32, 18, (-.16, -.02), .055, .12), "stiff": ((68, 82), 22, 5, (-.24, -.03), .10, .08)}   # stiff: lean 78 to 95, knees at most 14, bar 16 to 30 cm under the knee until 27 Dec 2026; new from Renaissance Periodization, Scott Herman and Squat University (knees barely unlocked and still, bar just under the knee to mid-shin, before the back rounds)
# two dumbbells (26 Dec 2026). foot = weights against the middle of the foot (m, - = in front): a plate is 9 cm round, so weights in front of the thighs hang that much further forward than
# a bar; front = shoulders in front of the weights at the bottom (m); fold = lowest trunk and knee bend at the bottom (deg), sink = how far the hips go down (m); touch = weights to the trunk at the top of a row (m)
ROWS["db_row"] = ((40, 75), (.24, .50), 9.)   # lower ribs
HANGS["db_romanian"] = ((65, 82), 32, 18, (-.20, -.02), .06, .12)
HANGS["db_deadlift"] = ((40, 62), 105, 100, (-.32, -.10), .08, .08)   # down to the shins, beside the legs
DBS = {"db_row": dict(foot=(-.12, .12), touch=(-.004, .03)), "db_romanian": dict(foot=(-.16, .02), front=(-.06, .14), sink=(-1., .10)),
       "db_deadlift": dict(foot=(-.06, .06), front=(-.06, .14), sink=(.15, .42), fold=65)}
HANGS["trap"] = ((40, 60), 110, 105, (-.36, -.10), .13, .08); DBS["trap"] = dict(DBS["db_deadlift"], sink=(.20, .48), plate=.225)   # trap bar (27 Dec 2026): starts on the floor, the handles go straight up beside the legs
# a squat with a weight at each side: deep = hip joint under the knee joint at the bottom (m; 0 = thighs level), toes = knees off the toe line while bent, at most (deg)
HANGS["db_squat"] = ((22, 42), 125, 120, (-.36, -.08), .14, .08)
DBS["db_squat"] = dict(foot=(-.06, .06), front=(-.06, .16), sink=(.30, .56), fold=90, deep=(-.02, .06), toes=10)
SHRUGS = {"shrug_bar": (-.035, .02), "shrug_db": (-.06, .06), "shrug_trap": (-.06, .06)}   # standing shrugs (26 Dec 2026): bar or weights against the middle of the foot (m)
# a split stance with a weight at each side (26 Dec 2026): left foot flat in front, right foot behind. Limits from coaching knowledge, set before any measuring:
# floor = skin of the back knee over the floor at the bottom (m), thigh = front hip joint under the knee joint at the bottom (m, 0 = level), front / back = knee bend at the bottom (deg), top = both knees standing, at most (deg),
# lean = trunk, least / most (deg), shin = front shin leans forward at the bottom (deg), pitch = back heel is up (deg), ankle = back foot bent up against its shin, at most (deg), between = hips between front ankle (0) and back foot (1)
SPLITS = {"split_squat": dict(floor=(.01, .05), thigh=(-.10, .05), front=(80, 115), back=(75, 115), top=35, lean=(-2, 14), shin=(-5, 25), pitch=(25, 75), ankle=38, between=(.25, .55), hold=None)}
# the same with the back foot on a bench, laces down (its skin to the pad = hold, m; the shoe is thicker than the foot): the back knee stays bent (top_back) and stops higher, the trunk may lean a little more;
# point = back foot stretched away from its shin, at most (deg); slide = the place where the foot rests moves from the toes to the instep, at most (m)
SPLITS["bulgarian"] = dict(SPLITS["split_squat"], floor=(.03, .16), front=(80, 118), back=(85, 135), top_back=105, lean=(0, 20), pitch=(120, 182), between=(.25, .60), hold=(-.004, .010), point=55, slide=.13)
# lunges (26 Dec 2026): the same, but one foot steps ("step": R = the right foot goes back, L = the left foot goes forward). Limits from coaching knowledge, set before any measuring:
# top = knees when the stepping foot lands, at most (it lands on a soft knee); stand = both knees standing (deg); over = hips in front of the ankles standing (m); rise = the stepping foot's highest point over the floor (m); length = the step (m); loop = whole clip (s)
SPLITS["reverse_lunge"] = dict(SPLITS["split_squat"], step="R", top=60, lean=(-2, 16), stand=(4, 14), over=(-.06, .12), rise=(.04, .14), length=(.60, 1.0), loop=(3.5, 5.0))
SPLITS["lunge"] = dict(SPLITS["reverse_lunge"], step="L")
# the same with a bar on the upper back, held as in the back squat ("bar"): foot = the bar in front of (-) or behind the middle of the standing foot while he stands (m); the trunk leans a little so that the bar stays over the feet;
# press = arm against the trunk (m), changed after the first measuring: the arms are those of the approved back squat, which measures -.0166 (its own checks never looked at it)
for m_ in ("reverse_lunge", "lunge"):
    SPLITS[m_ + "_bar"] = dict(SPLITS[m_], bar=True, lean=(0, 20), foot=(-.04, .04), press=-.020); WRISTS[m_ + "_bar"] = 42
# EMPTY hands (26 Dec 2026, prop "free"): "waist" = the open hands lie on the sides of the waist the whole time (hand_on: deepest point, and the part of the hand that is farthest off, m);
# "front" = the arms hang at the start and are level in front of the shoulders at the bottom. Limits set before measuring. Wrist: hands on the hips bend back, a healthy wrist reaches about 70
FREE = {"lunge_free": "waist", "air_squat": "level"}   # level: in front of the shoulders from the start to the end (the app's step; 26 Dec 2026, set before measuring)
SPLITS["lunge_free"] = dict(SPLITS["lunge"], bar=True, free=True); WRISTS["lunge_free"] = 60
HANGS["air_squat"] = HANGS["db_squat"]; DBS["air_squat"] = dict(DBS["db_squat"], free=True)
# Bulgarian split squat with the bar on the back (26 Dec 2026): over = the bar between the front ankle (0) and the back foot (1): nearly all the weight is on the front leg
# good morning (26 Dec 2026, set before any measuring): the bar lies ON the back (back = True), as in the squats: trunk at the top as they stand, arms as they hold it (press). foot = bar against the middle of the foot (m): it goes a little
# in front of it at the bottom, because the hips and thighs go far behind it and both together must balance; hips go back at least 20 cm
SPLITS["split_bar"] = dict(SPLITS["split_squat"], bar=True, press=-.020, lean=(0, 16), over=(.1, .55)); WRISTS["split_bar"] = 42   # split squat with the bar on the back (27 Dec 2026, set before measuring): the weight is between the feet
HANGS["good_morning"] = ((65, 82), 32, 18, (-9., 9.), 9., .20); DBS["good_morning"] = dict(back=True, foot=(-.12, .02), press=-.020); WRISTS["good_morning"] = 42
SPLITS["bulgarian_bar"] = dict(SPLITS["bulgarian"], bar=True, press=-.020, over=(0., .40)); WRISTS["bulgarian_bar"] = 42
# standing calf raises on a low block (26 Dec 2026). Limits from coaching knowledge, set BEFORE any measuring: the heel travels 7 to 10 cm in all, from clearly under the block's top (light stretch) to well over it; knees nearly straight and
# still; the body goes straight up and down (no swing over 2 cm); ball and toes stay on the block; the ankle does not roll out; the weight of body and load stands over the block all the time (kg = load: a pair of dumbbells or the bar, body 75)
CALVES = {"calf_smith": dict(kg=50), "calf_free": dict(kg=0), "calf_wall": dict(kg=0, wall=True), "calf_db": dict(kg=30), "calf_bar": dict(kg=50, floor=True)}
# floor = True: flat on the floor, no block (the app's step for the barbell calf raise; set 26 Dec 2026 before measuring): the soles lie on the floor at the start, the heels only rise from there, 7 to 9 cm; the weight stands over the ball of the foot
FLOOR = (np.array([[1., 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, -.05], [0, 0, 0, 1]]), [3., 3., .1])   # the floor as a flat box, its top at 0
FREE["calf_free"] = FREE["calf_wall"] = "hang"; WRISTS["calf_bar"] = WRISTS["calf_smith"] = 42
# deadlifts from another start than the plain one (26 Dec 2026). Limits from coaching knowledge, set BEFORE any measuring. "sumo_pull" (not "sumo": that is the squat, 27 Dec 2026): lean = trunk at the floor, more upright than the deadlift; stance = ankle from the middle (m), turn = toes out (deg), knees = most the
# knee may be off the toe line while bent (deg), inside = the grip at least so far inside the knee joint at the bottom (m), foot = bar against the middle of the turned foot (m), hips = hip joint under the knee joint at the bottom (m, - = over it), rise as in the deadlift
LIFTS = {"sumo_pull": dict(lean=(35, 55), stance=(.30, .42), turn=(25, 45), knees=10, inside=.08, foot=(-.045, .03), hips=(-.25, -.02), floor=True),
         # rack pull: the bar starts on two supports just under the knees (knee = bar against the knee joint, m), trunk leans less than from the floor, knees a little bent (deg), the hips over the knees; the shaft rests on the supports at the start and is never in them
         "rack": dict(lean=(38, 67), hips=(-.50, -.15), knee=(-.14, -.02), bend=(12, 56), rise=.3, rest=True)}   # bend was 45 and rise .5 (as the deadlift) before measuring; why they changed: hinge/CARDS.md
# arms that work from a bent-over trunk (26 Dec 2026): rear delt flies, kickbacks, the row with the chest on a bench. All limits set before measuring.
# kind fly = the arms open out to the sides, kick = only the elbow moves, row = to the ribs; lean = trunk from upright (deg); knee = bend (deg); stand = both feet flat on the floor under the body
BENTS = {"fly_bent": dict(kind="fly", lean=(55, 80), knee=(15, 45), stand=True), "kick_bent": dict(kind="kick", lean=(50, 80), knee=(15, 45), stand=True),
         # sitting on the end of a bench, chest near the knees, the weights below the legs (hang = hand in front of the shoulder joint at the start, minus = behind it, m)
         "fly_seat": dict(kind="fly", lean=(55, 80), knee=(55, 110), sit=True, hang=(-.22, -.02), leg=.015),
         # face down on a sloping bench (part role "chest"), on the toes: along = place of the hand along the trunk at the top (0 hips, 1 neck), out = elbows outside the shoulder joint at most (m)
         "row_prone": dict(kind="row", lean=(50, 66), knee=(3, 25), prone=True, along=(.30, .62), out=.14), "fly_prone": dict(kind="fly", lean=(50, 66), knee=(3, 25), prone=True)}
# one side on a flat bench (26 Dec 2026): right knee, shin and flat hand on the pad, left foot on the floor, only the left arm works; "one" = kneel_frame and its checks. The trunk is nearly level. Set before measuring.
BENTS["y_prone"] = dict(kind="y", lean=(50, 66), knee=(3, 25), prone=True)   # 27 Dec 2026, set before measuring: the arms rise forward and out, in line with the trunk
BENTS["row_one"] = dict(kind="row", lean=(70, 88), knee=(8, 30), one=True, along=(.15, .55), out=.12)
BENTS["kick_one"] = dict(kind="kick", lean=(70, 88), knee=(8, 30), one=True)
FLAT_WRIST = 85   # the wrist under a straight arm on a flat hand (deg)
HINGES = ("deadlift", *LIFTS, *ROWS, *HANGS, *SHRUGS, *SPLITS, *CALVES, *BENTS)


def calf_frame(P, F, rest, skin, foot, M, size, joints, load_y, move, toe, shoes=None):
    """one frame, left foot. skin = mask of the body's own points, foot = its points, M + size = the block, joints = (shoulder, hip, knee, ankle), toe = degrees the foot is turned out; shoes = {side: points}"""
    top = M[2][3] + size[2] / 2; edge = M[1][3] + size[1] / 2; q, r0 = P[foot], rest[foot]; z = q[:, 2] - top; low = r0[:, 2] < .012; heel = low & (r0[:, 1] > .02); ball = low & (r0[:, 1] < -.14) & (r0[:, 1] > -.17); toes = low & (r0[:, 1] <= -.17)
    S, H, K, A = (np.asarray(v, float) for v in joints); side = np.array([np.cos(np.radians(toe)), np.sin(np.radians(toe)), 0])
    T = F[skin[F].all(1)]; T = np.concatenate([T[:, [0, 1, 2]], T[:, [0, 2, 3]]]); a, b, c = (P[T[:, i]] - H for i in range(3)); v = np.einsum("ij,ij->i", a, np.cross(b, c)); y = float((v * (a + b + c)[:, 1]).sum() / (4 * v.sum()) + H[1]); kg = CALVES[move]["kg"]
    if CALVES[move].get("floor"):
        edge = float(q[ball][:, 1].mean()) + .012   # where the ball still carries, as the block's edge
    r = {"heel_up": float(z[heel].mean()), "ball_low": float(z[ball].min()), "ball_all": float(np.median((z - r0[:, 2])[ball])), "toes_low": float(z[toes].min()), "toes_all": float(np.median((z - r0[:, 2])[toes])), "foot_block": float(box(P[foot], np.asarray(M, float), size).min()),
         "on_block": float((edge - q[:, 1].min()) / (q[:, 1].max() - q[:, 1].min())), "weight_y": (75 * y + kg * load_y) / (75 + kg), "edge": float(edge), "toe_tip": float(q[toes][:, 1].min()), "sh_y": float(S[1]), "hip_y": float(H[1]), "hip_z": float(H[2]), "roll": float((A - q[ball].mean(0)) @ side)}
    if CALVES[move].get("floor"):
        r["heel_all"] = float(np.median((z - r0[:, 2])[heel]))
    for s, X in (shoes or {}).items():   # the shoe bends at the toes: nothing of it in the block, its front part on it
        d = box(X, np.asarray(M, float), size); f = X[X[:, 1] < edge - .03]; r["shoe_in_" + s] = float(d.min()); r["shoe_on_" + s] = float(f[:, 2].min() - top)
    return r


def wall_frame(P, rest, top, wall, block, joints):
    """the right hand flat on a wall in front (26 Dec 2026). wall, block = (matrix, size), joints = the right (shoulder, elbow, wrist, hand). Limits set before measuring, in calf_checks"""
    top = np.asarray(top).astype(str); right = rest[:, 0] < 0; on = lambda *p: np.any([np.char.startswith(top, q) for q in p], 0) & right; M, size = np.asarray(wall[0], float), wall[1]; d = box(P, M, size)
    hand = on("wrist", "metacarpal", "finger"); S, E, W = (np.asarray(v, float) for v in joints[:3]); a, b = E - S, W - E; rest_ = (top != "") & ~hand & ~on("lowerarm02")   # the forearm's end is as near as the hand
    return {"wall_far": float(max(d[on(q)].min() for q in ("metacarpal", "finger1", "finger2", "finger3", "finger4", "finger5"))), "wall_in": -float(d[hand].min()), "wall_hand": [float(v) for v in P[hand].mean(0)], "wall_body": float(d[rest_].min()),
            "wall_bend": float(np.degrees(np.arccos(np.clip(a @ b / np.linalg.norm(a) / np.linalg.norm(b), -1, 1)))), "wall_over": float(S[2] - P[hand][:, 2].mean()), "wall_block": float(block[0][1][3] - block[1][1] / 2 - (M[1][3] + size[1] / 2)), "wall_out": float(S[0] - P[hand][:, 0].mean())}


def calf_checks(rows, start, end, jump, up, down, move):
    # 27 Dec 2026: full stretch and full rise (experts/legs-hinge.md): heel 15 to 20 deg down and 35 to 40 up on a foot of 19 cm
    mx = lambda k: max(r[k] for r in rows); mn = lambda k: min(r[k] for r in rows); two = lambda k: (round(mn(k), 4), round(mx(k), 4)); span = lambda k: mx(k) - mn(k); A, Z = rows[start], rows[end]; way = Z["heel_up"] - A["heel_up"]; arms = [k for k in ("bend_L", "bend_R") if k in A]; bar = move in ("calf_bar", "calf_smith")
    C = [("heels under the top of the block at the start (m)", A["heel_up"], -.068 < A["heel_up"] < -.045), ("heels over it at the top (m)", Z["heel_up"], .105 < Z["heel_up"] < .126), ("way of the heel in all (m)", way, .15 < way < .195), ("start and top are the ends of the way (m beyond)", max(A["heel_up"] - mn("heel_up"), mx("heel_up") - Z["heel_up"]), max(A["heel_up"] - mn("heel_up"), mx("heel_up") - Z["heel_up"]) < .001),
         ("ball of the foot on the block, lowest / lifted off its rest at most (m)", (round(mn("ball_low"), 4), round(mx("ball_all"), 4)), -.004 < mn("ball_low") and mx("ball_all") < .006), ("toes on the block, lowest / lifted off its rest at most (m)", (round(mn("toes_low"), 4), round(mx("toes_all"), 4)), -.004 < mn("toes_low") and mx("toes_all") < .006),
         ("nothing of the foot in the block, deepest (m)", mn("foot_block"), mn("foot_block") > -.004), ("share of the foot that stands on the block", two("on_block"), .22 < mn("on_block") and mx("on_block") < .5),
         ("knees nearly straight, bend least / most (deg)", two("knee_bend"), 0 < mn("knee_bend") and mx("knee_bend") < 8), ("knees still (deg)", span("knee_bend"), span("knee_bend") < 1.5), ("trunk upright, lean least / most (deg)", two("lean"), -4 < mn("lean") and mx("lean") < 10 and span("lean") < 1),
         ("no swing: shoulders and hips forward and back (m)", max(span("sh_y"), span("hip_y")), max(span("sh_y"), span("hip_y")) < .02), ("body goes up (m)", Z["hip_z"] - A["hip_z"], (.045 if CALVES[move].get("floor") else .08) < Z["hip_z"] - A["hip_z"] < (.10 if CALVES[move].get("floor") else .16)), ("ankle does not roll to the side (m)", span("roll"), span("roll") < .004),
         ("weight over the block: in front of its edge / behind the tips of the toes, least (m)", (round(min(r["edge"] - r["weight_y"] for r in rows), 4), round(min(r["weight_y"] - r["toe_tip"] for r in rows), 4)), min(r["edge"] - r["weight_y"] for r in rows) > .005 and min(r["weight_y"] - r["toe_tip"] for r in rows) > .02),
         ("arm pressed into the trunk, deepest (m)", mn("arm_trunk"), mn("arm_trunk") > (-.020 if bar else -.012)), ("forearm pressed into the upper arm, deepest (m)", mn("fore_upper"), mn("fore_upper") > -.030), ("arms and hands to the legs, nearest (m)", mn("arm_leg"), mn("arm_leg") > .004),
         ("no jump: a skin point's step changes from frame to frame at most (m)", jump, jump < .012), ("lowering is slower than the lift (s)", (up, down), down > up * 1.2)]
    if CALVES[move].get("floor"):
        C = [c for c in C if not c[0].startswith(("heels under", "heels over", "way of the heel", "share of the foot"))]; C = [(n.replace("on the block", "on the floor").replace("in the block", "in the floor").replace("over the block: in front of its edge", "over the ball of the foot: in front of its rear edge"), *c) for n, *c in C]
        C += [("heels flat on the floor at the start (m off their rest)", A["heel_all"], abs(A["heel_all"]) < .003), ("heels never under the floor (m)", mn("heel_all"), mn("heel_all") > -.003), ("heels rise from the floor (m)", way, .105 < way < .126)]
    if CALVES[move].get("wall"):   # only the left arm hangs
        arms = ["bend_L"]; way_ = max(float(np.linalg.norm(np.array(q["wall_hand"]) - rows[0]["wall_hand"])) for q in rows)
        C += [("wall: palm and every finger on it, farthest (m)", mx("wall_far"), mx("wall_far") < .003), ("wall: hand in it, deepest (m)", mx("wall_in"), mx("wall_in") < .002), ("wall: hand does not move (m)", way_, way_ < .001), ("wall: elbow bend, least / most (deg)", two("wall_bend"), 10 <= mn("wall_bend") and mx("wall_bend") <= 45),
              ("wall: shoulder over the hand, least / most (m)", two("wall_over"), -.10 < mn("wall_over") and mx("wall_over") < .20), ("wall: hand outside the shoulder (m)", mx("wall_out"), -.08 < mn("wall_out") and mx("wall_out") < .10), ("wall: wrist bent back, most (deg)", mx("wrist_R"), mx("wrist_R") < FLAT_WRIST), ("wall: rest of the body, nearest (m)", mn("wall_body"), mn("wall_body") > .03), ("wall and block apart (m)", mn("wall_block"), mn("wall_block") > .01)]
    if not bar:
        lo, hi = min(mn(k) for k in arms), max(mx(k) for k in arms); C += [("arms hang long, elbow bend least / most (deg)", (round(lo, 1), round(hi, 1)), 4 < lo and hi < 20), ("arms still, elbow and hand against the shoulder (m)", max(span("hand_fwd_L"), span("hand_up_L")), max(span("hand_fwd_L"), span("hand_up_L")) < .004)]
    if move in ("calf_free", "calf_wall"):
        C += [("hands free of the trunk and thighs, nearest (m)", mn("hand_near"), mn("hand_near") > .004), ("hands beside the body, under the shoulders, in front by (m)", A["hand_fwd_L"], -.05 < A["hand_fwd_L"] < .12)]
    elif bar:
        C += [("bar on the upper back, least / most on any frame (m)", two("bar_trunk"), -.006 < mn("bar_trunk") and mx("bar_trunk") < .002), ("bar to the neck and head, nearest (m)", mn("bar_head"), mn("bar_head") > .015), ("bar to the arms, nearest (m)", mn("bar_arm"), mn("bar_arm") > .002), ("plates to the body, nearest (m)", mn("plate_body"), mn("plate_body") > .05)]
    else:
        C += [("dumbbells to trunk and legs, nearest (m)", min(mn("bar_trunk"), mn("bar_leg")), min(mn("bar_trunk"), mn("bar_leg")) > .005), ("plates to the forearms / the fists, nearest (m)", (round(mn("bar_arm"), 4), round(mn("plate_body"), 4)), mn("bar_arm") > .002 and mn("plate_body") > 0)]
    if "shoe_in_L" in A:   # only in Blender: the shoe is stiffer and thicker than the foot
        a, o = (min(r["shoe_in_" + s] for s in "LR" for r in rows if "shoe_in_" + s in r), [r["shoe_on_" + s] for s in "LR" for r in rows if "shoe_on_" + s in r])
        C += [("shoes: deepest in the block (m)", a, a > -.006), ("shoes: front part on the block, least / most (m)", (round(min(o), 4), round(max(o), 4)), -.006 < min(o) and max(o) < .006)]
    return C


def hinge_frame(c, joints, low, neck, hip, bar, knee, ankle, toe, weight=None):
    """weight = the left dumbbell's matrix; trunk and bar in one frame: low, neck = both ends of the spine, c = the bar's middle, joints = {"L": (shoulder, elbow, wrist, hand)}, toe = degrees the foot is turned out"""
    S, E = (np.asarray(v, float) for v in joints["L"][:2]); low, neck, c = (np.asarray(v, float) for v in (low, neck, c)); d = neck - low; n = np.linalg.norm(d); d = d / n
    a = np.radians(toe); w = np.asarray(knee, float) - np.asarray(ankle, float)   # knee_side: metres, because over an upright shin the angle says nothing
    back = np.array([0, d[2], -d[1]])   # square to the trunk, toward the back
    return {"lean": float(np.degrees(np.arctan2(-d[1], d[2]))), "sh_z": float(S[2]), "hip_z": float(hip[2]), "sh_front": float(c[1] - S[1]),
            "plate_low": float(c[2] - max(bar.get("plates", (.225,)))) if weight is None else float(weight_points(np.asarray(weight, float))[:, 2].min()), "bar_along": float((c - low) @ d / n), "elbow_back": float((E - S) @ back), "knee_side": float(w[0] * np.cos(a) + w[1] * np.sin(a)),
            "hip_y": float(hip[1]), "bar_knee": float(c[2] - knee[2]), "elbow_out": float(E[0] - S[0]), "shin_back": float(np.degrees(np.arctan2(w[1], w[2]))),
            "bar_z": float(c[2]), "ankle_x": float(ankle[0]), "knee_x": float(knee[0]), "toe": float(toe), "grip_x": float(joints["L"][3][0]), "thigh_out": float(np.degrees(np.arctan2(knee[0] - hip[0], hip[1] - knee[1])))}


SPINE = ("spine05", "spine04", "spine03", "spine02", "spine01", "neck01")
SPINE_FLAT, SH_BACK = -2.5, .006   # see back_line (27 Dec 2026): the middle between the standing body (0 deg, shoulders .007 in FRONT: every deadlift the experts called round had exactly this trunk) and the flat trunk they passed (-5 deg, .020 behind)


def back_line(spine, spine0, shoulder):
    """a flat back under load. spine, spine0 = the joints SPINE now and on the body at rest: degrees the back is bent forward more than standing (- = flatter), in all and at its worst joint;
    sh_drop = the shoulder joint against the line hip - neck, + = it hangs in front. Joints, not skin: the skin of the back moves with the hips, the arms and a lifted head"""
    J, J0 = (np.asarray(v, float) for v in (spine, spine0)); a, a0 = (np.degrees(np.unwrap(np.arctan2(-np.diff(v[:, 1]), np.diff(v[:, 2])))) for v in (J, J0)); b = np.diff(a) - np.diff(a0); d = J[-1] - J[0]; d = d / np.linalg.norm(d)
    return {"spine_bend": float(b.sum()), "spine_worst": float(b.max()), "sh_drop": float((J[0] - np.asarray(shoulder, float)) @ np.array([0, d[2], -d[1]]))}


def rest_frame(P, c, bar, skin, hand, solids):
    """the two supports of a rack pull: shaft to their tops, the body (skin) and the hands to them, and where along the bar they stand"""
    x = np.linspace(-bar["shaft"] / 2, bar["shaft"] / 2, 241); Q = np.stack([x, np.full(241, c[1]), np.full(241, c[2])], 1); X = P[skin]; H = P[hand]; far = [abs(M[0][3]) + s[0] / 2 for _, M, s in solids]
    return {"rest_gap": float(min(box(Q, np.asarray(M, float), s).min() for _, M, s in solids) - bar["shaft_r"]), "rest_body": float(min(box(X, np.asarray(M, float), s).min() for _, M, s in solids)), "rest_hand": float(min(box(H, np.asarray(M, float), s).min() for _, M, s in solids)),
            "rest_plate": float(bar["shaft"] / 2 - max(far)), "rest_line": float(max(abs(M[1][3] - c[1]) for _, M, s in solids))}


def free_hands(P, F, rest, top, sides=(1, -1)):
    """empty hands, both sides: every part of the hand (palm, each finger) against the trunk and thighs with the shorts on them (they stand 8.5 mm off the skin at the waist, more toward the hem at .838 m of the rest pose), and hand to hand.
    Thighs too: the skin on the front of the hip hangs on both, and the fingers lie there"""
    top = np.asarray(top).astype(str); on = lambda *p: np.any([np.char.startswith(top, q) for q in p], 0); T = on("spine", "breast", "root", "pelvis", "upperleg") & (rest[:, 2] > .86) & (rest[:, 2] < 1.40); B = F[T[F].all(1)]; N = normals(P, F)
    Q, M = dense(P + N * np.where(rest[:, 2] < 1.103, .0085 + .016 * np.clip((1.008 - rest[:, 2]) / .17, 0, 1) ** .8, 0.)[:, None], B), dense(N, B); M = M / np.maximum(np.linalg.norm(M, axis=1, keepdims=True), 1e-9); g = []
    for s in sides:
        for p in (("metacarpal",), ("finger1",), ("finger2",), ("finger3",), ("finger4",), ("finger5",)):
            X = P[on(*p) & (s * rest[:, 0] > 0)]; m = [9.]; u = np.linalg.norm(Q - X.mean(0), axis=1); u = u < u.min() + .16; Q_, M_ = Q[u], M[u]   # only the skin near this finger
            for i in range(0, len(X), 200):
                v = X[i:i + 200, None] - Q_[None]; d = np.linalg.norm(v, axis=2); j = d.argmin(1); k = np.arange(len(j)); h = (v[k, j] * M_[j]).sum(1); m.append(np.where((h < 0) & (d[k, j] < .05), h, d[k, j]).min())
            g.append(float(min(m)))
    H = on("wrist", "finger", "metacarpal"); return {"hand_near": min(g), "hand_far": max(g), "hands_apart": float(P[H & (rest[:, 0] > 0)][:, 0].min() - P[H & (rest[:, 0] < 0)][:, 0].max())}


def free_checks(rows, start, end, move):
    mx = lambda k: max(r[k] for r in rows); mn = lambda k: min(r[k] for r in rows); A, Z = rows[start], rows[end]
    if FREE[move] == "waist":
        return [("hands on the waist: no part deeper in trunk or thighs than (m)", mn("hand_near"), mn("hand_near") > -.004), ("hands on the waist: palm and every finger touch, farthest part (m)", mx("hand_far"), mx("hand_far") < .006)]
    arms = [k for k in ("bend_L", "bend_R") if k in A]; hi = [min(r[k] for k in arms) for r in rows], [max(r[k] for k in arms) for r in rows]   # the laptop kit measures one side of a move that is the same on both
    if FREE[move] == "level":
        return [("hands free of the trunk, nearest (m)", mn("hand_near"), mn("hand_near") > .01), ("hands apart from each other, nearest (m)", mn("hands_apart"), mn("hands_apart") > .05), ("arms long, elbow bend least / most (deg)", (min(hi[0]), max(hi[1])), 4 < min(hi[0]) and max(hi[1]) < 25),
                ("hands level with the shoulders in every frame, over (+) or under them (m)", (mn("hand_up_L"), mx("hand_up_L")), max(abs(mn("hand_up_L")), abs(mx("hand_up_L"))) < .10), ("hands far in front in every frame (m)", mn("hand_fwd_L"), mn("hand_fwd_L") > .45)]
    return [("hands free of the trunk, nearest (m)", mn("hand_near"), mn("hand_near") > .01), ("hands apart from each other, nearest (m)", mn("hands_apart"), mn("hands_apart") > .05), ("arms long, elbow bend least / most (deg)", (min(hi[0]), max(hi[1])), 4 < min(hi[0]) and max(hi[1]) < 25),
            ("standing: hands beside the legs, under the shoulders, in front by (m)", A["hand_fwd_L"], -.05 < A["hand_fwd_L"] < .16 and A["hand_up_L"] < -.5), ("bottom: hands level with the shoulders, over (+) or under them (m)", Z["hand_up_L"], abs(Z["hand_up_L"]) < .10 and Z["hand_fwd_L"] > .45)]


def arm_leg(P, F, arm, leg):
    """left arm and hand against the left leg (the arms hang just outside the knees): + = free, - = one inside the other"""
    N = normals(P, F); own = P[:, 0] > 0; A, B = P[arm & own], np.where(leg & own)[0]; o = 9.
    for i in range(0, len(A), 400):
        v = A[i:i + 400, None] - P[B][None]; d = np.linalg.norm(v, axis=2); j = d.argmin(1); k = np.arange(len(j)); h = (v[k, j] * N[B[j]]).sum(1); o = min(o, float(np.where((h < 0) & (d[k, j] < .05), h, d[k, j]).min()))
    return o


def kneel_frame(P, part, rest, top, things, joints, hips, weights):
    """One frame of a move with the right knee and the right hand on a bench (BENTS "one"). part = both sides, top = the bone of each point, things = [(name, role, matrix, size)] of the
    bench, role "seat" = its pad; hips = (left hip, right hip, right knee) joints; weights = the dumbbell's matrix"""
    top = np.asarray(top).astype(str); own = rest[:, 0] < 0; on = lambda *p: np.any([np.char.startswith(top, q) for q in p], 0) & own; Mp, sp = next((np.asarray(M, float), s) for _, role, M, s in things if role == "seat")
    pad = box(P, Mp, sp); every = np.min([box(P, np.asarray(M, float), s) for _, _, M, s in things], 0); low = on("lowerleg"); lz = rest[low][:, 2]; a, b = lz.min(), lz.max(); foot = on("foot", "toe"); W = np.concatenate([weight_points(np.asarray(m, float)) for m in weights])
    g = [pad[on(p)].min() for p in ("metacarpal", "finger1", "finger2", "finger3", "finger4", "finger5")]; (hl, hr, kr), S, R_ = (np.asarray(v, float) for v in hips), np.asarray(joints["L"][0], float), np.asarray(joints["R"][0], float)
    rest_of = part["trunk"] | part["head"] | ((part["arm"] | part["hand"]) & ~own); th = kr - hr
    return {"knee_pad": float(pad[on("upperleg", "lowerleg") & (np.abs(rest[:, 2] - b) < .10)].min()), "shin_pad": float(pad[low & (rest[:, 2] < a + .5 * (b - a))].min()), "foot_pad": float(every[foot].min()), "leg_bench_L": float(every[part["leg"] & ~own].min()),
            "flat_far": float(max(g)), "flat_in": -float(min(pad[on("wrist", "finger", "metacarpal")].min(), 9.)), "body_bench": float(every[rest_of].min()), "weight_bench": float(min(box(W, np.asarray(M, float), s).min() for _, _, M, s in things)),
            "turn": float(np.degrees(np.arctan2(S[2] - R_[2], S[0] - R_[0]))), "tilt": float(np.degrees(np.arctan2(hl[2] - hr[2], hl[0] - hr[0]))), "thigh_R": float(np.degrees(np.arctan2(-th[1], -th[2]))), "still": [float(v) for q in (joints["R"][0], joints["R"][1], joints["R"][2], kr) for v in q]}


def kneel_checks(rows):
    """limits set before measuring; the pad is soft, so knee and shin may press 12 mm into it as on the other benches, the flat hand 4 mm"""
    mx = lambda k: max(r[k] for r in rows); mn = lambda k: min(r[k] for r in rows); two = lambda k: (round(mn(k), 4), round(mx(k), 4)); move = max(abs(a - b) for r in rows for a, b in zip(r["still"], rows[0]["still"]))
    return [("kneeling knee on the pad, least / most (m)", two("knee_pad"), -.012 < mn("knee_pad") and mx("knee_pad") < .002), ("shin on the pad, least / most (m)", two("shin_pad"), -.012 < mn("shin_pad") and mx("shin_pad") < .002), ("kneeling foot free of the bench, nearest (m)", mn("foot_pad"), mn("foot_pad") > -.004),
            ("kneeling thigh about upright, forward (deg)", two("thigh_R"), -12 < mn("thigh_R") and mx("thigh_R") < 15), ("standing leg to the bench, skin, nearest (m)", mn("leg_bench_L"), mn("leg_bench_L") > .015), ("flat hand: palm and every finger on the pad, farthest (m)", mx("flat_far"), mx("flat_far") < .003), ("flat hand: skin in the pad, deepest (m)", mx("flat_in"), mx("flat_in") < .004),
            ("supporting arm straight, elbow bend least / most (deg)", two("bend_R"), 3 < mn("bend_R") and mx("bend_R") < 16), ("supporting wrist bent back (deg)", mx("wrist_R"), mx("wrist_R") < FLAT_WRIST), ("supporting arm and knee do not move (m)", move, move < .002), ("trunk does not turn, shoulder line off level (deg)", two("turn"), max(abs(mn("turn")), abs(mx("turn"))) < 8),
            ("hips level (deg)", two("tilt"), max(abs(mn("tilt")), abs(mx("tilt"))) < 4), ("trunk, head and working arm to the bench, nearest (m)", mn("body_bench"), mn("body_bench") > .02), ("dumbbell to the bench, nearest (m)", mn("weight_bench"), mn("weight_bench") > .02),
            ("skin of the heel to the floor, least / most (m)", two("heel"), -.004 < mn("heel") and mx("heel") < .002), ("skin of the ball of the foot to the floor, least / most (m)", two("ball"), -.004 < mn("ball") and mx("ball") < .002), ("belly and thigh pressed together, deepest (m)", mn("belly_thigh"), mn("belly_thigh") > -.050)]


def bent_checks(rows, start, end, jump, up, down, move):
    """two dumbbells, the trunk bent forward and still, see BENTS; start = arms down (kick: elbows bent), end = the squeeze"""
    mx = lambda k: max(r[k] for r in rows); mn = lambda k: min(r[k] for r in rows); two = lambda k: (round(mn(k), 4), round(mx(k), 4)); m = BENTS[move]; s = [x for x in ("L" if m.get("one") else "LR") if "bend_" + x in rows[0]]; A, Z = rows[start], rows[end]
    at = lambda k, r: [round(r[k + x], 4) for x in s]; within = lambda v, a, b: all(a < x < b for x in v); every = lambda k: [round(v, 4) for x in s for v in (mn(k + x), mx(k + x))]; span = lambda k: max(mx(k + x) - mn(k + x) for x in s)
    C = [("dumbbell to the trunk, nearest (m)", mn("bar_trunk"), mn("bar_trunk") > (-.004 if m["kind"] == "row" else .005)), ("dumbbell to the legs, skin, nearest (m); the shorts stand off up to 0.02", mn("bar_leg"), mn("bar_leg") > m.get("leg", .022)), ("dumbbell to the head, nearest (m)", mn("bar_head"), mn("bar_head") > .05),
         ("plates to the arms, nearest (m)", mn("bar_arm"), mn("bar_arm") > .002), ("plates to the fists, nearest (m)", mn("plate_body"), mn("plate_body") > 0), *([] if m.get("one") else [("dumbbell to dumbbell, nearest (m)", mn("two_weights"), mn("two_weights") > .01)]), ("dumbbells over the floor, lowest (m)", mn("plate_low"), mn("plate_low") > .02),
         ("trunk held still, lean least / most (deg)", two("lean"), mx("lean") - mn("lean") < 1 and m["lean"][0] < mn("lean") and mx("lean") < m["lean"][1]), ("knees bent and still, least / most (deg)", two("knee_bend"), mx("knee_bend") - mn("knee_bend") < 1 and m["knee"][0] < mn("knee_bend") and mx("knee_bend") < m["knee"][1])]
    if m["kind"] == "fly":
        C += [("elbows a little bent and still, all frames (deg)", every("bend_"), within(every("bend_"), 10, 25) and span("bend_") < 6), ("arms hang straight down at the start, hand in front of the shoulder joint (m)", at("hand_fwd_", A), within(at("hand_fwd_", A), *m.get("hang", (-.08, .10)))), ("hands under the chest at the start, out from the shoulder joint (m)", at("hand_out_", A), within(at("hand_out_", A), -.12, .06)),
              ("hand about level with the shoulder joint at the top, up (m)", at("hand_up_", Z), within(at("hand_up_", Z), -.10, .05)), ("hand never higher than the shoulder joint + 5 cm (m)", max(every("hand_up_")), max(every("hand_up_")) < .05), ("arms go out to the side at the top (m)", at("hand_out_", Z), min(at("hand_out_", Z)) > .45),
              ("at the top the hand is beside the shoulder, in front of it (m)", at("hand_fwd_", Z), within(at("hand_fwd_", Z), -.10, .20)), ("elbow not under the hand at the top (m)", [round(a - b, 4) for a, b in zip(at("el_up_", Z), at("hand_up_", Z))], min(a - b for a, b in zip(at("el_up_", Z), at("hand_up_", Z))) > -.03),
              ("shoulders are drawn back at the top, joint rises (m)", Z["sh_z"] - A["sh_z"], .008 < Z["sh_z"] - A["sh_z"] < .06)]
    elif m["kind"] == "y":
        C += [("elbows a little bent and still, all frames (deg)", every("bend_"), within(every("bend_"), 4, 25) and span("bend_") < 6), ("arms hang straight down at the start, hand in front of the shoulder joint (m)", at("hand_fwd_", A), within(at("hand_fwd_", A), -.08, .10)), ("hands under the chest at the start, out from the shoulder joint (m)", at("hand_out_", A), within(at("hand_out_", A), -.12, .06)),
              ("hands over the shoulder joints at the top, up (m)", at("hand_up_", Z), within(at("hand_up_", Z), .12, .42)), ("hands far in front at the top (m)", at("hand_fwd_", Z), within(at("hand_fwd_", Z), .28, .60)), ("arms open like a Y at the top, hand out from the shoulder joint (m)", at("hand_out_", Z), within(at("hand_out_", Z), .20, .45)),
              ("top is the highest point of the hands (m)", max(every("hand_up_")) - max(at("hand_up_", Z)), max(every("hand_up_")) - max(at("hand_up_", Z)) < .005)]
    elif m["kind"] == "kick":
        C += [("elbows well bent at the start (deg)", at("bend_", A), within(at("bend_", A), 78, 105)), ("arms nearly straight at the end, elbow bend (deg)", at("bend_", Z), within(at("bend_", Z), 4, 16)), ("upper arms still: elbow moves up, forward, out (m)", [round(span(k), 4) for k in ("el_up_", "el_fwd_", "el_out_")], max(span(k) for k in ("el_up_", "el_fwd_", "el_out_")) < .012),
              ("upper arms along the trunk, elbow off its line, + = toward the back (m)", two("elbow_back"), -.05 < mn("elbow_back") and mx("elbow_back") < .09), ("elbows by the sides, out from the shoulder joint (m)", every("el_out_"), within(every("el_out_"), -.02, .11)), ("hands go back, behind the elbow at the end (m)", [round(a - b, 4) for a, b in zip(at("el_fwd_", Z), at("hand_fwd_", Z))], min(a - b for a, b in zip(at("el_fwd_", Z), at("hand_fwd_", Z))) > .20),
              ("hand stays on its arc round the elbow, distance changes (m)", span("reach_"), span("reach_") < .008)]
    if m.get("sit"):
        up_ = A["sh_z"] - (A["bar_z"] - A["bar_knee"])
        C += [("chest near the knees, shoulder joint over the knee joint (m)", up_, .05 < up_ < .38), ("weights below the legs at the start, hand under the knee joint (m)", -A["bar_knee"], -A["bar_knee"] > .12), ("belly and thigh pressed together, deepest (m)", mn("belly_thigh"), mn("belly_thigh") > -.080),
              ("skin of the heel to the floor, least / most (m)", two("heel"), -.004 < mn("heel") and mx("heel") < .002), ("skin of the ball of the foot to the floor, least / most (m)", two("ball"), -.004 < mn("ball") and mx("ball") < .002)]
    if m["kind"] == "row":
        C += [("arms long at the start, elbow bend (deg)", at("bend_", A), within(at("bend_", A), 5, 22)), ("arms hang straight down at the start, hand in front of the shoulder joint (m)", at("hand_fwd_", A), within(at("hand_fwd_", A), -.08, .10)), ("way of the weights (m)", Z["bar_z"] - A["bar_z"], Z["bar_z"] - A["bar_z"] > .25),
              ("hand at the ribs at the top, along the trunk, 0 = hips, 1 = neck", Z["bar_along"], m["along"][0] < Z["bar_along"] < m["along"][1]), ("weight close to the trunk at the top (m)", Z["bar_trunk"], Z["bar_trunk"] < .06), ("elbows go back past the trunk's middle line (m)", Z["elbow_back"], Z["elbow_back"] > .06), ("elbows close to the body, outside the shoulder at most (m)", max(every("el_out_")), max(every("el_out_")) < m["out"])]
    if m.get("prone"):
        C += [("head to the pad, nearest (m)", mn("head_pad"), mn("head_pad") > .01), ("on the toes: skin of the ball of the foot to the floor, least / most (m)", two("ball"), -.004 < mn("ball") and mx("ball") < .002), ("heels up (m)", mn("heel"), mn("heel") > .04), ("knees well over the floor, joint (m)", mn("bar_z") - mn("bar_knee"), mn("bar_z") - mn("bar_knee") > .2)]
    if m.get("stand"):
        C += [("shoulders over the feet or a little in front, joint in front of the middle of the foot (m)", A["sh_front"] - A["bar_foot"], -.02 < A["sh_front"] - A["bar_foot"] < .25), ("knee off the line of the foot, + = outward, least / most (m)", two("knee_side"), -.045 < mn("knee_side") and mx("knee_side") < .06), ("belly and thigh pressed together, deepest (m)", mn("belly_thigh"), mn("belly_thigh") > -.050),
              ("skin of the heel to the floor, least / most (m)", two("heel"), -.004 < mn("heel") and mx("heel") < .002), ("skin of the ball of the foot to the floor, least / most (m)", two("ball"), -.004 < mn("ball") and mx("ball") < .002)]
    if m.get("one"):
        C += kneel_checks(rows)
    return C + [("arm pressed into the trunk, deepest (m)", mn("arm_trunk"), mn("arm_trunk") > -.012), ("forearm pressed into the upper arm, deepest (m)", mn("fore_upper"), mn("fore_upper") > -.030), ("arms and hands to the legs, nearest (m)", mn("arm_leg"), mn("arm_leg") > .004),
                ("no jump: a skin point's step changes from frame to frame at most (m)", jump, jump < .012), ("lowering is slower than the lift (s)", (up, down), down > up * 1.2)]


def hinge_checks(rows, start, end, jump, up, down, move, bar=True):
    """move = "deadlift" (the recipe's field "check" says where the bar starts: "floor": true) or one of ROWS or HANGS; start, end = frames of the two poses"""
    if move in SPLITS:
        return (lunge_checks if "step" in SPLITS[move] else split_bar_checks if SPLITS[move].get("bar") else split_checks)(rows, start, end, jump, down, up, move)   # "end" is the bottom here: the way to it is the lowering
    if move in BENTS:
        return bent_checks(rows, start, end, jump, up, down, move)
    if move in CALVES:
        return calf_checks(rows, start, end, jump, up, down, move)
    if move in SHRUGS:
        return shrug_checks(rows, start, end, jump, up, down, move, bar)
    mx = lambda k: max(r[k] for r in rows); mn = lambda k: min(r[k] for r in rows); two = lambda k: (round(mn(k), 4), round(mx(k), 4)); A, Z = rows[start], rows[end]; row = move in ROWS; hang = HANGS.get(move); db = DBS.get(move, {}); lift = LIFTS.get(move, {}); FOOT = db.get("foot") or lift.get("foot") or ((-.12, .12) if row else (-.035, .02)); FRONT = db.get("front", (-.02, .16)); SINK = db.get("sink", (-1., .10)); TOUCH = db.get("touch", (-.004, .012))
    arms = [k for k in ("bend_L", "bend_R") if k in A]; lo, hi = min(mn(k) for k in arms), max(mx(k) for k in arms); st, top = (A, Z) if row or A["sh_z"] < Z["sh_z"] else (Z, A)
    if st is Z:   # the clip starts standing: the way to "end" is the lowering
        up, down = down, up
    C = [("bar to the trunk, nearest (m)", mn("bar_trunk"), mn("bar_trunk") > (-.004 if row else .005)), ("bar to the legs, skin, nearest (m)", mn("bar_leg"), mn("bar_leg") > (.02 if row else .003)),
         ("bar to the head, nearest (m)", mn("bar_head"), mn("bar_head") > .05), ("bar to the arms, nearest (m)", mn("bar_arm"), mn("bar_arm") > (.005 if bar else .002)), ("plates to the body, nearest (m)" if bar else "plates to the fists, nearest (m)", mn("plate_body"), mn("plate_body") > (.05 if bar else 0)),
         ("bar against the middle of the foot, + = nearer the heel, least / most (m)", two("bar_foot"), FOOT[0] < mn("bar_foot") and mx("bar_foot") < FOOT[1])]
    if not bar and mn("two_weights") < 9: C.append(("dumbbell to dumbbell, nearest (m)", mn("two_weights"), mn("two_weights") > .01))
    if row:
        LEAN, ALONG, OUT = ROWS[move]
        C += [("trunk held still, lean least / most (deg)", two("lean"), mx("lean") - mn("lean") < 1 and LEAN[0] < mn("lean") and mx("lean") < LEAN[1]), ("arms nearly straight at the bottom, elbow bend (deg)", lo, 5 < lo < 22),
              ("bar touches the trunk at the top (m)", Z["bar_trunk"], TOUCH[0] < Z["bar_trunk"] < TOUCH[1]), ("place of the bar along the trunk at the top, 0 = hips, 1 = neck", Z["bar_along"], ALONG[0] < Z["bar_along"] < ALONG[1]),
              ("elbows go back past the trunk's middle line (m)", Z["elbow_back"], Z["elbow_back"] > .06), ("way of the bar (m)", Z["bar"][2] - A["bar"][2] if "bar" in A else 9., "bar" not in A or Z["bar"][2] - A["bar"][2] > .25)]
        if OUT < 9:
            C += [("elbows close to the body, outside the shoulder at most (m)", mx("elbow_out"), mx("elbow_out") < OUT)]
        if move == "row_floor":
            C += [("plates on the floor at the bottom, never under it (m)", (round(A["plate_low"], 4), round(mn("plate_low"), 4)), abs(A["plate_low"]) < .002 and mn("plate_low") > -.002)]
    else:
        near = max(r["bar_leg"] for r in rows); g = (st, top); third = [r for r in rows if r["sh_z"] - st["sh_z"] < .3 * (top["sh_z"] - st["sh_z"])]; q = max(third, key=lambda r: r["sh_z"])
        rise = (q["hip_z"] - st["hip_z"]) / max(1e-6, q["sh_z"] - st["sh_z"])
        C += [("bar stays close to the legs, farthest from the skin (m)", near, near < (hang[4] if hang else .055)), ("arms straight all the way, elbow bend least / most (deg)", (round(lo, 1), round(hi, 1)), 4 < lo and hi < 17),
              ("trunk at the top, off upright (deg)", top["lean"], -4 < top["lean"] < 4), ("knees at the top, bend (deg)", top["knee_bend"], top["knee_bend"] < 14), ("shoulders over or a little in front of the bar at the bottom (m)", st["sh_front"], FRONT[0] < st["sh_front"] < FRONT[1])]
        if "spine_bend" in A:
            C += [("back flat: bent forward against standing, in all / at the worst joint (deg)", (round(mx("spine_bend"), 1), round(mx("spine_worst"), 1)), mx("spine_bend") < SPINE_FLAT and mx("spine_worst") < .5)] + ([] if db.get("free") else [("shoulders pulled back, joint behind the spine line, least (m)", -mx("sh_drop"), -mx("sh_drop") > SH_BACK)])
        if hang:
            C += [("trunk at the bottom, lean (deg)", st["lean"], hang[0][0] < st["lean"] < hang[0][1]), ("knees bend, least / most (deg)" if "fold" in db else "knees stay soft, bend least / most (deg)", two("knee_bend"), mx("knee_bend") < hang[1] and mx("knee_bend") - mn("knee_bend") < hang[2] and st["knee_bend"] > db.get("fold", -1)),
                  ("bar at the bottom against the knee joint, - = below (m)", st["bar_knee"], hang[3][0] < st["bar_knee"] < hang[3][1]), ("hips go back (m)", st["hip_y"] - top["hip_y"], st["hip_y"] - top["hip_y"] > hang[5]),
                  ("hips go down (m)" if "fold" in db else "hips hardly sink (m)", top["hip_z"] - st["hip_z"], SINK[0] < top["hip_z"] - st["hip_z"] < SINK[1]), ("plates never reach the floor, lowest (m)", mn("plate_low"), mn("plate_low") > .02) if "plate" not in db else
                  ("plates on the floor at the bottom, never in it (m)", (round(min(r["bar"][2] for r in rows) - db["plate"], 4), round(st["bar"][2] - db["plate"], 4)), min(r["bar"][2] for r in rows) - db["plate"] > -.002 and st["bar"][2] - db["plate"] < .003)]
            if "deep" in db:
                deep = max(r["hip_under_knee"] for r in rows) - st["hip_under_knee"]; off = max(abs(r["knee_out"]) for r in rows if r["hip_under_knee"] > -.30)
                C += [("thighs level at the bottom, hip joint under the knee joint (m)", st["hip_under_knee"], db["deep"][0] < st["hip_under_knee"] < db["deep"][1]), ("deepest point is in the stop at the bottom (m deeper)", deep, deep < .001),
                      ("knees off the toe line while bent, worst (deg)", off, off < db["toes"])]
        else:
            C += [("order at the bottom: knee under hip under shoulder (m)", (round(-st["hip_under_knee"], 3), round(st["sh_z"] - st["hip_z"], 3)), st["hip_under_knee"] < -.05 and st["sh_z"] - st["hip_z"] > .08),
                  ("hips and shoulders rise together, hips / shoulders in the first third", rise, lift.get("rise", .5) < rise < 1.7), ("plates never under the floor, lowest (m)", mn("plate_low"), mn("plate_low") > -.002)]
        if lift:
            C += [("trunk at the bottom, lean (deg)", st["lean"], lift["lean"][0] < st["lean"] < lift["lean"][1]), ("hip joint under the knee joint at the bottom (m, - = over it)", st["hip_under_knee"], lift["hips"][0] < st["hip_under_knee"] < lift["hips"][1]), ("way of the bar (m)", top["bar_z"] - st["bar_z"], top["bar_z"] > st["bar_z"] + .15), ("start and top are the ends of the way (m beyond)", max(st["bar_z"] - mn("bar_z"), mx("bar_z") - top["bar_z"]), max(st["bar_z"] - mn("bar_z"), mx("bar_z") - top["bar_z"]) < .001)]
        if lift.get("rest"):
            C = [c for c in C if not c[0].startswith("plates never under the floor")] + [("bar just under the knee at the start, against the joint (m)", st["bar_knee"], lift["knee"][0] < st["bar_knee"] < lift["knee"][1]), ("knees a little bent at the start (deg)", st["knee_bend"], lift["bend"][0] < st["knee_bend"] < lift["bend"][1]), ("plates never near the floor, lowest (m)", mn("plate_low"), mn("plate_low") > .05),
                  ("bar lies on both supports at the start (m)", st["rest_gap"], abs(st["rest_gap"]) < .001), ("bar never in the supports (m)", mn("rest_gap"), mn("rest_gap") > -.001), ("bar well over them at the top (m)", top["rest_gap"], top["rest_gap"] > .15), ("body to the supports, nearest (m)", mn("rest_body"), mn("rest_body") > .03), ("hands to the supports, nearest (m)", mn("rest_hand"), mn("rest_hand") > .015),
                  ("supports clear of the plates, along the bar (m)", mn("rest_plate"), mn("rest_plate") > .015), ("supports under the bar's line, off by (m)", mx("rest_line"), mx("rest_line") < .02)]
        if "stance" in lift:
            low = [r for r in rows if r["knee_bend"] > 60]; off = max(abs(r["thigh_out"] - r["toe"]) for r in low); ks = [r["knee_side"] for r in low]   # the shin is upright here, so the thigh says where the knee points
            C += [("wide stance, ankle from the middle (m)", two("ankle_x"), lift["stance"][0] < mn("ankle_x") and mx("ankle_x") < lift["stance"][1]), ("toes turned out (deg)", st["toe"], lift["turn"][0] < st["toe"] < lift["turn"][1]), ("thighs off the toe line while bent, worst (deg)", off, off < lift["knees"]), ("knees over the foot while bent, off its line, + = outward (m)", (round(min(ks), 4), round(max(ks), 4)), -.045 < min(ks) and max(ks) < .06),
                  ("hands inside the knees at the bottom, knee joint outside the grip by (m)", st["knee_x"] - st["grip_x"], st["knee_x"] - st["grip_x"] > lift["inside"]), ("plates on the floor at the start (m)", st["plate_low"], abs(st["plate_low"]) < .002)]
    if db.get("back"):
        C = [c for c in C if not c[0].startswith(("bar to the trunk", "bar to the head", "bar stays", "bar at the bottom", "bar to the arms", "arms straight", "shoulders over", "trunk at the top"))] + [
            ("bar on the upper back, least / most on any frame (m)", two("bar_trunk"), -.006 < mn("bar_trunk") and mx("bar_trunk") < .002), ("bar to the neck and head, nearest (m)", mn("bar_head"), mn("bar_head") > .015), ("bar to the arms, nearest (m)", mn("bar_arm"), mn("bar_arm") > .002), ("trunk at the top, off upright (deg)", top["lean"], -4 < top["lean"] < 10)]
    if db.get("free"):   # empty hands: what is said of a bar or weights says nothing
        C = [c for c in C if not c[0].startswith(("bar", "plates", "dumbbell", "arms straight", "shoulders over"))] + free_checks(rows, start, end, move)
    return C + [("calf and thigh pressed together, deepest (m)", mn("calf_thigh"), mn("calf_thigh") > -.050),
                ("belly and thigh pressed together, deepest (m); the trunk lies on the thighs, less than half a thigh", mn("belly_thigh"), mn("belly_thigh") > -.080),
                ("arm pressed into the trunk, deepest (m)", mn("arm_trunk"), mn("arm_trunk") > db.get("press", -.012)), ("forearm pressed into the upper arm, deepest (m)", mn("fore_upper"), mn("fore_upper") > -.030),
                ("arms and hands to the legs, nearest (m)", mn("arm_leg"), mn("arm_leg") > .004), *([] if "stance" in lift else [("knee off the line of the foot, + = outward, least / most (m)", two("knee_side"), -.045 < mn("knee_side") and mx("knee_side") < .06)]),
                ("skin of the heel to the floor, least / most (m)", two("heel"), -.004 < mn("heel") and mx("heel") < .002), ("skin of the ball of the foot to the floor, least / most (m)", two("ball"), -.004 < mn("ball") and mx("ball") < .002),
                ("no jump: a skin point's step changes from frame to frame at most (m)", jump, jump < .012), ("lowering is slower than the lift (s)", (up, down), down > up * 1.2)]


def split_frame(P, F, part, leg, foot, joints, turn, weights, bench=()):
    """A split stance: the right leg, both hips and what the left half does not show. part = the whole body's points, leg = "L" / "R": leg points, foot = "L" / "R": foot points,
    joints = {"L" / "R": (hip, knee, ankle)}, turn = (yaw of the left foot, yaw of the right foot, deg the right heel is up), weights = {"L", "R"}: matrices, bench = [(matrix, size)] of the boxes under the back foot"""
    J = {s: [np.asarray(v, float) for v in q] for s, q in joints.items()}; (H, K, A), (h, k, a) = J["L"], J["R"]; ang = lambda u, v: float(np.degrees(np.arccos(np.clip(u @ v / np.linalg.norm(u) / np.linalg.norm(v), -1, 1))))
    o = P * [-1, 1, 1]; own = P[:, 0] < 0; q = P[foot["R"]]; low = np.concatenate([P[leg["R"]][np.linalg.norm(P[leg["R"]] - k, axis=1) < .13]]); y = float(foot_mid(P[foot["R"]]))
    calf = lambda s: P[leg[s]][np.einsum("ij,j->i", P[leg[s]] - J[s][1], J[s][2] - J[s][1]) > .02]; U, V = calf("L")[::3], calf("R")[::3]; w = K - A
    lean = float(np.degrees(np.arctan2(k[1] - a[1], k[2] - a[2])))   # the back shin's own lean, toes forward = minus
    more = {}
    if bench:
        gap = lambda Q: min(float(box(Q, *t).min()) for t in bench); r_ = np.setdiff1d(np.where(part["leg"])[0], foot["R"]); more = {"foot_bench": gap(P[foot["R"]]), "leg_bench": gap(P[r_]), "weight_bench": min(gap(weight_points(M)) for M in weights.values()) if weights else 9.}
    f = P[foot["L"]]; more.update(low_L=float(f[:, 2].min()), heel_R=float(q[q[:, 1] > a[1]][:, 2].min(initial=9.)), front_R=float(q[q[:, 1] < a[1] - .08][:, 2].min(initial=9.)), ankle_y_L=float(A[1]), ankle_y_R=float(a[1]))
    return {**more, "hips_level": float(abs(H[2] - h[2])), "hips_square": float(abs(H[1] - h[1])), "knee_L": ang(K - H, A - K), "knee_R": ang(k - h, a - k), "knee_floor": float(low[:, 2].min()), "ball_R": float(q[:, 2].min()), "back_mid": y,
            "knee_toes": float(P[foot["L"]][:, 1].min() - K[1]), "shin_fwd": float(np.degrees(np.arctan2(-w[1], w[2]))), "back_side": float(abs(k[0] - h[0] - (a[0] - h[0]) * np.linalg.norm(k - h) / (np.linalg.norm(k - h) + np.linalg.norm(a - k)))),
            "pitch": float(turn[2]), "back_ankle": float(-lean - turn[2]), "between": float((H[1] - A[1]) / (y - A[1])), "legs_apart": float(min(np.linalg.norm(V[i:i + 300, None] - U[None], axis=2).min() for i in range(0, len(V), 300))),
            "weight_leg": min(float(weight(P[part["leg"]], M).min()) for M in weights.values()) if weights else 9., "arm_leg_R": arm_leg(o, F[:, ::-1], (part["arm"] | part["hand"]) & own, part["leg"] & own)}


def foot_mid(q):
    """y of the ball of a foot that stands on it: the middle of the points close to its lowest one"""
    return q[q[:, 2] < q[:, 2].min() + .012][:, 1].mean()


def split_checks(rows, start, end, jump, up, down, move):
    """(name, value, good); numbers from curl_frame, carry_frame, hinge_frame, arm_leg (left = front leg) and split_frame; start = standing, end = bottom"""
    mx = lambda k: max(r[k] for r in rows); mn = lambda k: min(r[k] for r in rows); two = lambda k: (round(mn(k), 4), round(mx(k), 4)); Q = SPLITS[move]; A, Z = rows[start], rows[end]; within = lambda k, v: v[0] < mn(k) and mx(k) < v[1]; at = lambda k, v: v[0] < Z[k] < v[1]
    arms = ("bend_L", "bend_R"); lo, hi = min(mn(k) for k in arms), max(mx(k) for k in arms); low = min(r["hip_z"] for r in rows); way = A["bar"][2] - Z["bar"][2]
    return [("hips level, one side higher than the other at most (m)", mx("hips_level"), mx("hips_level") < .002), ("hips square, one side in front of the other at most (m)", mx("hips_square"), mx("hips_square") < .01), ("trunk nearly upright, lean least / most (deg)", two("lean"), within("lean", Q["lean"])),
            ("front: skin of the heel to the floor, least / most (m)", two("heel"), within("heel", (-.004, .002))), ("front: skin of the ball of the foot to the floor, least / most (m)", two("ball"), within("ball", (-.004, .002))),
            ("front: knee joint past the toes, at most (m)", mx("knee_toes"), mx("knee_toes") < .03), ("front: shin leans forward at the bottom (deg)", Z["shin_fwd"], at("shin_fwd", Q["shin"])), ("front: knee off the line of the foot, + = outward, least / most (m)", two("knee_side"), within("knee_side", (-.045, .06))),
            ("front: thigh about level at the bottom, hip joint under the knee joint (m)", Z["hip_under_knee"], at("hip_under_knee", Q["thigh"])), ("front: knee bend at the bottom (deg)", Z["knee_L"], at("knee_L", Q["front"])), ("back: knee bend at the bottom (deg)", Z["knee_R"], at("knee_R", Q["back"])),
            ("both knees standing, bend at most (deg)", (round(A["knee_L"], 1), round(A["knee_R"], 1)), A["knee_L"] < Q["top"] and A["knee_R"] < Q.get("top_back", Q["top"]) and min(A["knee_L"], A["knee_R"]) > 5), ("back: skin of the knee over the floor at the bottom (m)", Z["knee_floor"], at("knee_floor", Q["floor"]) and mn("knee_floor") > Z["knee_floor"] - .001),
            ("back: knee straight under its hip, sideways off the line hip - ankle (m)", mx("back_side"), mx("back_side") < .05), ("back: heel is up, least / most (deg)", two("pitch"), within("pitch", Q["pitch"])), ("back: foot bent up against the shin, most (deg)", mx("back_ankle"), mx("back_ankle") < Q["ankle"]),
            *([("back: ball of the foot on its place, least / most (m)", two("ball_R"), within("ball_R", (-.004, .002)))] if not Q["hold"] else [("back: foot on the bench, skin to the pad, least / most (m)", two("foot_bench"), within("foot_bench", Q["hold"])), ("back: foot stretched away from the shin, most (deg)", -mn("back_ankle"), -mn("back_ankle") < Q["point"]),
               ("legs to the bench, nearest (m)", mn("leg_bench"), mn("leg_bench") > .005), ("weights to the bench, nearest (m)", mn("weight_bench"), mn("weight_bench") > .03)]), ("back: the ball of the foot does not slide, forward and back in all (m)", mx("back_mid") - mn("back_mid"), mx("back_mid") - mn("back_mid") < Q.get("slide", .03)),
            ("hips between the feet, 0 = front ankle, 1 = back foot, least / most", two("between"), within("between", Q["between"])), ("hips go straight down, forward and back in all (m)", mx("hip_y") - mn("hip_y"), mx("hip_y") - mn("hip_y") < .10), ("hips go down (m)", A["hip_z"] - Z["hip_z"], A["hip_z"] - Z["hip_z"] > .22), ("deepest point is in the stop at the bottom (m deeper)", Z["hip_z"] - low, Z["hip_z"] - low < .001),
            ("way of the weights (m)", way, way > .22), ("arms straight all the way, elbow bend least / most (deg)", (round(lo, 1), round(hi, 1)), 4 < lo and hi < 17), ("weights hang straight under the shoulders, forward and back of them (m)", two("sh_front"), within("sh_front", (-.04, .04))), ("weights to the trunk, nearest (m)", mn("bar_trunk"), mn("bar_trunk") > .005),
            ("weights to both legs, skin, nearest (m)", mn("weight_leg"), mn("weight_leg") > .003), ("weights to the head, nearest (m)", mn("bar_head"), mn("bar_head") > .05), ("plates to the forearms, nearest (m)", mn("bar_arm"), mn("bar_arm") > .002), ("plates to the fists, nearest (m)", mn("plate_body"), mn("plate_body") > 0), ("plates never reach the floor, lowest (m)", mn("plate_low"), mn("plate_low") > .02),
            ("arms and hands to the legs, nearest (m)", min(mn("arm_leg"), mn("arm_leg_R")), min(mn("arm_leg"), mn("arm_leg_R")) > .004), ("lower legs apart, nearest (m)", mn("legs_apart"), mn("legs_apart") > .02), ("arm pressed into the trunk, deepest (m)", mn("arm_trunk"), mn("arm_trunk") > Q.get("press", -.012)), ("forearm pressed into the upper arm, deepest (m)", mn("fore_upper"), mn("fore_upper") > -.030),
            ("calf and thigh pressed together, deepest (m)", mn("calf_thigh"), mn("calf_thigh") > -.050), ("belly and thigh pressed together, deepest (m)", mn("belly_thigh"), mn("belly_thigh") > -.065),
            ("no jump: a skin point's step changes from frame to frame at most (m)", jump, jump < .012), ("lowering is slower than the lift (s)", (up, down), down > up * 1.2)]


def split_bar_checks(rows, start, end, jump, up, down, move):
    """a split squat with the bar on the back: split_checks without what hangs at the sides, and the bar's own rules"""
    mn = lambda k: min(r[k] for r in rows); mx = lambda k: max(r[k] for r in rows); O = SPLITS[move]["over"]; v = [(r["bar"][1] - r["ankle_y_L"]) / (r["back_mid"] - r["ankle_y_L"]) for r in rows]
    return [c for c in split_checks(rows, start, end, jump, up, down, move) if not c[0].startswith(("arms straight", "weights", "plates"))] + [
        ("bar on the upper back, least / most on any frame (m)", (round(mn("bar_trunk"), 4), round(mx("bar_trunk"), 4)), -.006 < mn("bar_trunk") and mx("bar_trunk") < .002), ("bar to the neck and head, nearest (m)", mn("bar_head"), mn("bar_head") > .025), ("bar to arm and leg, nearest (m)", min(mn("bar_arm"), mn("bar_leg")), min(mn("bar_arm"), mn("bar_leg")) > .002),
        ("plates to the body, nearest (m)", mn("plate_body"), mn("plate_body") > .05), ("bar between the front ankle (0) and the back foot (1), least / most", (round(min(v), 3), round(max(v), 3)), O[0] < min(v) and max(v) < O[1])]


def stands(rows, s, ref):
    """is the foot s ("L" / "R") on the floor where it stands in the frame ref? one answer for each frame. The left foot lands on its heel and rolls down: its lowest point runs from heel to ball, so its ankle tells the place"""
    low, mid = ("low_L", "ankle_y_L") if s == "L" else ("ball_R", "back_mid")
    return [abs(r[low] - ref[low]) < .002 and abs(r[mid] - ref[mid]) < .03 for r in rows]


def lunge_checks(rows, start, end, jump, up, down, move):
    """a split squat with a step: split_checks on the frames in which the stepping foot stands in its far place; what concerns the arms, the trunk and the standing foot on all frames; then the step itself"""
    Q = SPLITS[move]; s = Q["step"]; far = stands(rows, s, rows[end]); near = stands(rows, s, rows[start]); i = end
    while i > 0 and far[i - 1]:
        i -= 1
    j = end
    while j < len(rows) - 1 and far[j + 1]:
        j += 1
    down_ = rows[i:j + 1]; C = split_checks(down_, 0, end - i, jump, up, down, move); every = {n: (n, v, ok) for n, v, ok in split_checks(rows, start, end, jump, up, down, move)}
    if Q.get("bar"):   # nothing hangs at the sides: the bar lies on the back
        C = [c for c in C if not c[0].startswith(("arms straight", "weights", "plates", *(("arms and hands to the legs",) if Q.get("free") else ())))]; mn = lambda k: min(r[k] for r in rows); mx = lambda k: max(r[k] for r in rows); foot = rows[start]["bar_foot"]
        C += free_checks(rows, start, end, move) if Q.get("free") else [("bar on the upper back, least / most on any frame (m)", (round(mn("bar_trunk"), 4), round(mx("bar_trunk"), 4)), -.006 < mn("bar_trunk") and mx("bar_trunk") < .002), ("bar to the neck and head, nearest (m)", mn("bar_head"), mn("bar_head") > .025), ("bar to arm and leg, nearest (m)", min(mn("bar_arm"), mn("bar_leg")), min(mn("bar_arm"), mn("bar_leg")) > .002),
              ("plates to the body, nearest (m)", mn("plate_body"), mn("plate_body") > .05), ("standing: bar over the middle of the foot, + = nearer the heel (m)", foot, Q["foot"][0] < foot < Q["foot"][1])]
    ALL = ("hips level", "hips square", "trunk nearly", "arms", "weights", "plates", "lower legs", "arm pressed", "forearm", "calf", "belly", "deepest") + (("front: skin", "front: knee") if s == "R" else ("back: ball", "back: the ball"))
    C = [every[c[0]] if c[0] in every and c[0].startswith(ALL) and "at the bottom" not in c[0] else c for c in C]; two = lambda R_, k: (round(min(r[k] for r in R_), 4), round(max(r[k] for r in R_), 4)); A, Z = rows[start], rows[end]; H = Z["hip_z"] + (down_[0]["hip_z"] - Z["hip_z"]) * .67
    if s == "L":   # it lands on the heel: the ball of the foot follows at once
        span = lambda k, R_: max(r[k] for r in R_) - min(r[k] for r in R_); v = span("ankle_y_R", [r for r in rows if r["pitch"] < 15]), span("back_mid", [r for r in rows if r["pitch"] >= 15])   # flat, the lowest point is anywhere under the sole
        C = [(c[0], max(v), max(v) < Q.get("slide", .03)) if c[0].startswith("back: the ball") else c for c in C]
        v = two([r for r in down_ if r["hip_z"] < H], "ball"); C = [(c[0] + ", from the first third of the way down", v, -.004 < v[0] and v[1] < .002) if c[0].startswith("front: skin of the ball") else c for c in C]
    low = "low_L" if s == "L" else "ball_R"; mid = "ankle_y_L" if s == "L" else "back_mid"; start_ = [r for r, n in zip(rows, near) if n]; air = [r for r, n, f in zip(rows, near, far) if not n and not f]; ank = "ankle_y_" + s; flat = [A[k] for k in ("heel", "ball", "heel_R", "front_R")]; over = A["ankle_y_L"] - A["hip_y"]; n = len(rows) / 30; high = max(r[low] for r in rows)
    slide = max(max(r[mid] for r in R_) - min(r[mid] for r in R_) for R_ in (start_, down_)); other = "R" if s == "L" else "L"; o_ = "ball_R" if s == "L" else "ball"
    return C + [("standing: both feet flat on the floor, skin least / most (m)", (round(min(flat), 4), round(max(flat), 4)), -.004 < min(flat) and max(flat) < .002), ("standing: feet side by side, one in front of the other at most (m)", abs(A["ankle_y_L"] - A["ankle_y_R"]), abs(A["ankle_y_L"] - A["ankle_y_R"]) < .02),
                ("standing: knee bend left, right (deg)", (round(A["knee_L"], 1), round(A["knee_R"], 1)), Q["stand"][0] < min(A["knee_L"], A["knee_R"]) and max(A["knee_L"], A["knee_R"]) < Q["stand"][1]), ("standing: hips in front of the ankles (m)", over, Q["over"][0] < over < Q["over"][1]),
                ("the step, ankle to ankle at the bottom (m)", abs(Z[ank] - A[ank]), Q["length"][0] < abs(Z[ank] - A[ank]) < Q["length"][1]), ("stepping foot: lowest point on any frame, never under the floor (m)", min(r[low] for r in rows), min(r[low] for r in rows) > -.004), ("stepping foot: highest over the floor in the step (m)", high, Q["rise"][0] < high < Q["rise"][1]),
                ("stepping foot: does not slide while it stands (m)", slide, slide < .03), ("the step has an air phase, there and back (s)", len(air) / 30, .5 < len(air) / 30 < 2.4), ("both knees never locked, least bend (deg)", min(min(r["knee_L"], r["knee_R"]) for r in rows), min(min(r["knee_L"], r["knee_R"]) for r in rows) > 4),
                ("standing foot: the ball stays down on all frames, least / most (m)", two(rows, o_), -.004 < two(rows, o_)[0] and two(rows, o_)[1] < .002), ("the hips never rise above standing (m)", max(r["hip_z"] for r in rows) - A["hip_z"], max(r["hip_z"] for r in rows) - A["hip_z"] < .01), ("whole clip (s)", n, Q["loop"][0] <= n <= Q["loop"][1])]


def shrug_checks(rows, start, end, jump, up, down, move, bar=True):
    """standing shrug: only the shoulders move, straight up, and carry the weight on long arms. Limits from coaching knowledge, set before measuring"""
    mx = lambda k: max(r[k] for r in rows); mn = lambda k: min(r[k] for r in rows); two = lambda k: (round(mn(k), 4), round(mx(k), 4)); A, Z = rows[start], rows[end]; w = "bar" if bar else "dumbbell"
    arms = [k for k in ("bend_L", "bend_R") if k in A]; lo, hi = min(mn(k) for k in arms), max(mx(k) for k in arms); y = [r["bar"][1] - r["sh_front"] for r in rows]; rise = Z["sh_z"] - A["sh_z"]; way = Z["bar"][2] - A["bar"][2]; FOOT = SHRUGS[move]
    C = [("shoulders rise (m)", rise, .045 < rise < .10), ("the weight rises with them, less by at most 1.5 cm (m)", way, rise - .015 < way < rise + .015), ("shoulders go straight up, forward and back in all (m)", max(y) - min(y), max(y) - min(y) < .025),
         ("arms stay long, elbow bend least / most (deg)", (round(lo, 1), round(hi, 1)), 4 < lo and hi < 17), ("trunk upright and still, lean least / most (deg)", two("lean"), -4 < mn("lean") and mx("lean") < 4 and mx("lean") - mn("lean") < .5),
         ("knees soft and still, bend least / most (deg)", two("knee_bend"), mx("knee_bend") < 14 and mx("knee_bend") - mn("knee_bend") < .5), (w + " to the trunk, nearest (m)", mn("bar_trunk"), mn("bar_trunk") > .005), (w + " to the legs, skin, nearest (m)", mn("bar_leg"), mn("bar_leg") > .003),
         (w + " stays close to the legs, farthest (m)", mx("bar_leg"), mx("bar_leg") < (.055 if bar else .13 if TRAP else .08)), (w + (" to the arms, nearest (m)" if bar else " plates to the forearms, nearest (m)"), mn("bar_arm"), mn("bar_arm") > (.005 if bar else .002)),
         ("plates to the body, nearest (m)" if bar else "plates to the fists, nearest (m)", mn("plate_body"), mn("plate_body") > (.05 if bar else 0)), (w + " against the middle of the foot, + = nearer the heel, least / most (m)", two("bar_foot"), FOOT[0] < mn("bar_foot") and mx("bar_foot") < FOOT[1])]
    if not bar and mn("two_weights") < 9: C.append(("dumbbell to dumbbell, nearest (m)", mn("two_weights"), mn("two_weights") > .01))
    return C + [("arm pressed into the trunk, deepest (m)", mn("arm_trunk"), mn("arm_trunk") > -.012), ("arms and hands to the legs, nearest (m)", mn("arm_leg"), mn("arm_leg") > .004),
                ("skin of the heel to the floor, least / most (m)", two("heel"), -.004 < mn("heel") and mx("heel") < .002), ("skin of the ball of the foot to the floor, least / most (m)", two("ball"), -.004 < mn("ball") and mx("ball") < .002),
                ("no jump: a skin point's step changes from frame to frame at most (m)", jump, jump < .012), ("lowering is slower than the lift (s)", (up, down), down > up * 1.2)]


# ---- a handle on a cable that is not a wide pulldown: pushdowns and seated rows (25 Dec 2026); arms and feet from curl_frame, trunk from hinge_frame ----

# limits per move, set from coaching knowledge before any measuring. out = elbow outside the shoulder joint, least / most on any frame (m); along = handle at the end, 0 = hips,
# 1 = neck; back = elbows behind the trunk's middle line at the end, at least (m); flare = elbows out at the end, at least (m); palm = palms up at the start: the bar lies on the hand, at least so far over the forearm's line (m); long = elbow bend of arms that stay long (deg); curl = a curl from a LOW wheel, its limits as in curl_checks; apart = the rope's ends off each other at the start / end (m); thumbs = the thumb end of the grip points outward, 0 = straight ahead or up, 90 = straight out, at the start / end (deg): the palms turn up
CABLES = {"preacher_cable": dict(out=(-.03, .11), bench="curl", up=(105, 178)), "skull_cable": dict(out=(-.03, .11), bench="ext", up=(95, 170)),   # with a bench (27 Dec 2026): body, bench and arms from a looked-at free-weight recipe; up = the cable off upright (deg)
          "pushdown": dict(out=(-.03, .10)), "cable_row": dict(out=(-.03, .10), along=(.10, .34), back=.06),
          "rope_pushdown": dict(out=(-.03, .10), apart=((.10, .24), (.34, .52))), "v_pushdown": dict(out=(-.08, .06)), "reverse_pushdown": dict(out=(-.03, .10), palm=.015), "straight_pulldown": dict(out=(-.03, .16), long=(8, 22)), "rope_pullover": dict(out=(-.03, .16), long=(8, 22), apart=((.10, .24), (.24, .40))), "cable_curl": dict(out=(-.01, .09), curl=1, palm=.015), "cable_curl_back": dict(out=(-.01, .10), curl=1), "cable_upright": dict(out=(-.02, .32), lift=1), "cable_shrug": dict(out=(-.02, .16), lift=0), "rope_curl": dict(out=(-.01, .09), curl=1, apart=((.10, .30), (.10, .30))),
          "rope_curl_out": dict(out=(-.01, .09), curl=1, apart=((.10, .30), (.34, .52)), thumbs=((-30, 20), (45, 90))),
          "cable_row_bar": dict(out=(-.03, .19), along=(.10, .34), back=.06), "cable_row_wide": dict(out=(-.02, .28), along=(.34, .62), back=.03, flare=.13)}


def handle_parts(c, p):
    """[(point, point, radius, is it a grip)] of the handle in the world, middle at c"""
    c = np.asarray(c, float)
    if p["type"] in arc.SHAPES:
        return [(c + a, c + b, r, g) for a, b, r, g in arc.SHAPES[p["type"]](p)]
    L = lat_line(c, p); L = L if p.get("out", .12) else L[1:3]
    return [(a, b, p.get("r", .016), True) for a, b in zip(L, L[1:])]


def handle_gap(P, c, p, grips=None):
    """points to the handle; grips True / False = only the grips / only the rest"""
    q = [capsule(P, a, b, r) for a, b, r, g in handle_parts(c, p) if grips is None or g == grips]
    return np.min(q, 0) if q else np.full(len(P), 9.)


def foot_gap(P, things):
    """points to the nearest foot plate, None without one"""
    q = [box(P, M, s) for _, role, _, M, s in things if role == "foot"]
    return np.min(q, 0) if q else None


def rope_shape(bar):
    """numbers of a rope as it hangs: turn = from the line of the fist to the line fist - eye"""
    a, t = (np.asarray(v, float) for v in bar["parts"][0][:2]); q = np.asarray(bar["eye"], float) - t; d = t - a; return {"apart": 2 * bar["grip_x"], "strand": bar["strand"], "rope_turn": float(np.degrees(np.arccos(np.clip(q @ d / np.linalg.norm(q) / np.linalg.norm(d), -1, 1))))}


def cable_frame(P, F, part, fingers, foot, ankle, toe, sets, joints, bar, c, wheel, cable_r, things, spine, leg):
    """One frame. wheel = the fixed point where the cable meets its wheel; things as in lat_frame (role "pad" = seat, "foot" = foot plate, "" = frame);
    spine = (low, neck), leg = (hip, knee) of the left side; joints as in curl_frame."""
    r = curl_frame(P, F, part, {}, foot, ankle, toe, sets, joints, weights={}); r.update(hinge_frame(c, joints, *spine, leg[0], bar, leg[1], ankle, toe))
    c, wheel = np.asarray(c, float), np.asarray(wheel, float); d = handle_gap(P, c, bar); g = handle_gap(P, c, bar, True)
    for k in ("trunk", "head", "arm", "leg"):
        r["bar_" + k] = float(d[part[k]].min())
    f = {k: float(g[i].min()) for k, i in fingers.items()}
    r["finger_gap"] = max(f.values()); r["loose"] = max(f, key=f.get); r["finger_in"] = -min(float(g[part["hand"]].min()), min(f.values()))
    r["hand_frame"] = float(handle_gap(P[part["hand"]], c, bar, False).min()); r["hand_mid"] = float(np.abs(P[part["hand"], 0]).min())   # the rest of the handle to the hands; the hands to the middle line
    N = normals(P, F); r["hand_trunk"] = min(small_gap(P, N, np.where(part["hand"] & ((1 if s == "L" else -1) * P[:, 0] > 0))[0][::3], v["arm_trunk"][1]) for s, v in sets.items())
    r["hand_leg"] = arm_leg(P, F, part["hand"], part["leg"]); e, w, h = (np.asarray(v, float) for v in joints["L"][1:4]); f = (w - e) / np.linalg.norm(w - e); r["palm_up"] = float(((h - w) - (h - w) @ f * f)[2])   # which way the palm looks: the grip off the forearm's line, + = up
    if bar["type"] == "rope":   # turn = from the line of the fist to the line fist - eye
        t = np.asarray(bar["parts"][0][1], float); q = np.asarray(bar["eye"], float) - t; d_ = t - np.asarray(bar["parts"][0][0], float); r["apart"], r["strand"] = 2 * bar["grip_x"], bar["strand"]; r["rope_turn"] = float(np.degrees(np.arccos(np.clip(q @ d_ / np.linalg.norm(q) / np.linalg.norm(d_), -1, 1)))); r["thumb_out"] = float(np.degrees(np.arcsin(np.clip(-d_[0] * np.sign(t[0]) / np.linalg.norm(d_), -1, 1))))
    eye = c + bar.get("eye", [0, 0, .05]); w = capsule(P, eye, wheel, cable_r); r["cable_head"] = float(w[part["head"]].min())
    r["cable_body"] = float(w[part["trunk"] | part["arm"] | part["leg"]].min()); r["cable_hand"] = float(w[part["hand"]].min())
    r["cable_up"] = float(np.degrees(np.arctan2(np.hypot(*(wheel - eye)[:2]), wheel[2] - eye[2]))); r["cable_out"] = float(np.linalg.norm(wheel - eye))
    k = np.asarray(leg[1], float); u, v = k - leg[0], np.asarray(ankle, float) - k; r["knee_bend"] = float(np.degrees(np.arccos(np.clip(u @ v / np.linalg.norm(u) / np.linalg.norm(v), -1, 1))))
    body = part["trunk"] | part["head"] | part["arm"] | part["leg"] | part["hand"]; line = np.concatenate([a + (b - a) * np.linspace(0, 1, 40)[:, None] for a, b, *_ in handle_parts(c, bar)]); near = far = (9., "")
    for nm, role, shape, M, s in things:
        fn = {"box": box, "cyl": cyl}[shape]; near = min(near, (float(fn(line, M, s).min()) - bar.get("r", .016), nm)); q = fn(P, M, s)
        if role == "bench":
            r["bench_body"] = min(r.get("bench_body", 9.), float(q[body].min())); r["bench_cable"] = min(r.get("bench_cable", 9.), float(fn(eye + (wheel - eye) * np.linspace(0, 1, 60)[:, None], M, s).min()))
        elif role == "pad":
            r["seat"] = float(q[part["trunk"] | part["leg"]].min())
        elif role != "foot":
            far = min(far, (float(q[body].min()), nm))
        else:   # which way the sole points: the plate's own -Y
            y = (P[foot] - np.asarray(ankle, float)) @ -M[:3, 1]
            if M[0, 3] * ankle[0] > 0: h = box(P[foot], M, s); r["heel"], r["ball"] = float(h[y < 0].min()), float(h[y > .08].min())
    r["bar_machine"], r["machine_part"] = near; r["frame_body"], r["frame_part"] = far
    return r


def cable_checks(rows, start, end, jump, up, down, move):
    """rows also hold "rise" = how much the plates are lifted. up, down = seconds of the way to "end" and back"""
    mx = lambda k: max(r[k] for r in rows); mn = lambda k: min(r[k] for r in rows); two = lambda k: (round(mn(k), 4), round(mx(k), 4)); A, Z = rows[start], rows[end]; row = "row" in move; lim = CABLES[move]; o0, o1 = lim["out"]
    s = [x for x in "LR" if "bend_" + x in A]; at = lambda k, r: [round(r[k + x], 4) for x in s]; within = lambda v, a, b: all(a < x < b for x in v)
    arm = lambda r, x: np.array([r["el_fwd_" + x], r["el_out_" + x], r["el_up_" + x]]) / np.linalg.norm([r["el_fwd_" + x], r["el_out_" + x], r["el_up_" + x]])
    rise = max(abs(r["rise"] - (r["cable_out"] - A["cable_out"])) for r in rows); lean = mx("lean") - mn("lean")
    C = [("handle to the head, nearest (m)", mn("bar_head"), mn("bar_head") > .05), ("handle to the arms, nearest (m)", mn("bar_arm"), mn("bar_arm") > .005), ("handle to the machine, nearest (m)", mn("bar_machine"), mn("bar_machine") > .05),
         ("rest of the handle to the hands, nearest (m)", mn("hand_frame"), mn("hand_frame") > .001), ("hands to the middle line (they do not touch each other), nearest (m)", mn("hand_mid"), mn("hand_mid") > .002),
         ("hands to the legs, skin, nearest (m)", mn("hand_leg"), mn("hand_leg") > (.02 if row else .022)), ("cable to the head, nearest (m)", mn("cable_head"), mn("cable_head") > .06), ("cable to trunk, arms and legs, nearest (m)", mn("cable_body"), mn("cable_body") > .03),
         ("cable to the hands, nearest (m)", mn("cable_hand"), mn("cable_hand") > .005), ("frame to the body, nearest (m)", mn("frame_body"), mn("frame_body") > .03), ("plates rise as much as the cable is pulled, worst (m)", rise, rise < .001), ("way of the plates (m)", mx("rise"), mx("rise") > (.30 if row else .03 if lim.get("lift") == 0 else .25)),
         ("elbows close to the sides, outside the shoulder joint, least / most (m)", (round(min(mn("el_out_" + x) for x in s), 4), round(max(mx("el_out_" + x) for x in s), 4)), min(mn("el_out_" + x) for x in s) > o0 and max(mx("el_out_" + x) for x in s) < o1)]
    if row:
        touch = min(Z["bar_trunk"], Z["hand_trunk"])
        C += [("cable off level, worst (deg)", max(abs(mx("cable_up") - 90), abs(mn("cable_up") - 90)), max(abs(mx("cable_up") - 90), abs(mn("cable_up") - 90)) < 2), ("trunk upright, lean least / most, + = forward (deg)", two("lean"), -8 < mn("lean") and mx("lean") < 10 and lean < 10),
              ("arms nearly straight at the start, elbow bend (deg)", at("bend_", A), within(at("bend_", A), 5, 20)), ("handle or hands at the belly at the end (m)", touch, -.004 < touch < .012), ("handle and hands to the trunk, nearest on any frame (m)", min(mn("bar_trunk"), mn("hand_trunk")), min(mn("bar_trunk"), mn("hand_trunk")) > -.004),
              ("place of the handle along the trunk at the end, 0 = hips, 1 = neck", Z["bar_along"], lim["along"][0] < Z["bar_along"] < lim["along"][1]), ("elbows go back past the trunk's middle line (m)", Z["elbow_back"], Z["elbow_back"] > lim["back"]), ("handle to the legs, skin, nearest (m)", mn("bar_leg"), mn("bar_leg") > .02),
              ("hips and thighs to the seat, least / most (m)", two("seat"), -.008 < mn("seat") and mx("seat") < .002), ("knees soft, bend least / most (deg)", two("knee_bend"), 18 < mn("knee_bend") and mx("knee_bend") < 32 and mx("knee_bend") - mn("knee_bend") < 4)]
        if "flare" in lim: C += [("elbows wide at the end, outside the shoulder joint (m)", at("el_out_", Z), within(at("el_out_", Z), lim["flare"], 9))]
    elif "bench" in lim:
        span = lambda k: max(mx(k + x) - mn(k + x) for x in s); low, high = A, Z; bent = ("bend at the start", A, (4, 26)), ("bend at the end", Z, (105, 150))
        if lim["bench"] == "ext": bent = ("bend at the start", A, (85, 130)), ("bend at the end", Z, (4, 22))
        C += [("elbow " + n + " (deg)", at("bend_", q), within(at("bend_", q), *v)) for n, q, v in bent] + [("the elbow stays in its place, moves at most (m)", max(span("el_fwd_"), span("el_out_"), span("el_up_")), max(span("el_fwd_"), span("el_out_"), span("el_up_")) < .03), ("hand stays on its arc round the elbow, distance changes (m)", span("radius_"), span("radius_") < .012),
              ("the cable pulls from below, off upright, least / most (deg)", two("cable_up"), lim["up"][0] < mn("cable_up") and mx("cable_up") < lim["up"][1]), ("trunk still, lean changes (deg)", lean, lean < 1), ("body on the bench, deepest (m)", two("bench_body"), -.035 < mn("bench_body") and mx("bench_body") < .004),
              ("cable to the bench, nearest (m)", mn("bench_cable"), mn("bench_cable") > .03), ("plates never under their rest (m)", mn("rise"), mn("rise") > -.001), ("bar to the legs, skin, nearest (m)", mn("bar_leg"), mn("bar_leg") > .022), ("bar to the trunk, nearest (m)", mn("bar_trunk"), mn("bar_trunk") > .005)]
    elif "curl" in lim:   # curl from a low wheel (26 Dec 2026): the curl's own limits (curl_checks), the cable pulls from the front and below
        span = lambda k: max(mx(k + x) - mn(k + x) for x in s); low = 180 - mn("cable_up"); way_ = "reach_" if "thumbs" in lim else "radius_"   # hands that also go apart: the whole distance, not only the side view
        C += [("arms nearly straight at the bottom, elbow bend (deg)", at("bend_", A), within(at("bend_", A), 5, 25)), ("arms well bent at the top, elbow bend (deg)", at("bend_", Z), within(at("bend_", Z), 105, 145)), ("hand over the shoulder joint at the top (m)", at("hand_up_", Z), within(at("hand_up_", Z), -.16, .04)),
              ("elbow moves forward in all (m)", span("el_fwd_"), span("el_fwd_") < .08), ("elbow moves sideways in all (m)", span("el_out_"), span("el_out_") < .02), ("hand stays on its arc round the elbow, distance changes (m)", span(way_), span(way_) < .008),
              ("the cable pulls from the front and below, off upright, worst (deg)", low, low < 36), ("trunk upright and still, lean least / most, + = forward (deg)", two("lean"), -4 < mn("lean") and mx("lean") < 6 and lean < 1), ("bar to the thighs, skin, nearest (m); the shorts stand off up to 0.02", mn("bar_leg"), mn("bar_leg") > .022),
              ("bar to the trunk, nearest (m)", mn("bar_trunk"), mn("bar_trunk") > .005), ("knees soft, bend least / most (deg)", two("knee_bend"), 3 < mn("knee_bend") and mx("knee_bend") < 20)]
        if "palm" in lim: C += [("palms up on the way: the bar lies over the line of the forearms (m)", mx("palm_up"), mx("palm_up") > lim["palm"])]
    elif "lift" in lim:   # upright row (1) and shrug (0) from a low wheel (27 Dec 2026): the free-weight move's own path, the cable pulls from the front and below
        low = 180 - mn("cable_up"); bend = [r["bend_" + x] for r in rows for x in s]
        C += [("the cable pulls from the front and below, off upright, worst (deg)", low, low < 40), ("trunk upright and still, lean least / most, + = forward (deg)", two("lean"), -4 < mn("lean") and mx("lean") < 8 and lean < 2), ("bar to the thighs, skin, nearest (m); the shorts stand off up to 0.02", mn("bar_leg"), mn("bar_leg") > .022),
              ("bar to the trunk, nearest (m)", mn("bar_trunk"), mn("bar_trunk") > .005), ("arms nearly straight at the start, elbow bend (deg)", at("bend_", A), within(at("bend_", A), 2, 25)), ("knees soft, bend least / most (deg)", two("knee_bend"), 1 < mn("knee_bend") and mx("knee_bend") < 22)]
        if lim["lift"]: C += [("bar at chest height at the end, against the shoulder joint, up (m)", at("hand_up_", Z), within(at("hand_up_", Z), -.26, -.06)), ("elbows lead: higher than the hands at the end (m)", [round(a - b, 4) for a, b in zip(at("el_up_", Z), at("hand_up_", Z))], min(a - b for a, b in zip(at("el_up_", Z), at("hand_up_", Z))) > .03)]
        else: C += [("arms stay straight, elbow bend least / most (deg)", (round(min(bend), 1), round(max(bend), 1)), max(bend) < 25 and max(bend) - min(bend) < 10)]
    elif "long" in lim:   # straight-arm pulldown (26 Dec 2026): long arms sweep from eye height to the thighs, only the shoulder joints move
        bends = [r["bend_" + x] for r in rows for x in s]; way = [float(np.degrees(np.arctan2(r["hand_up_" + x], r["hand_fwd_" + x]))) for r in (A, Z) for x in s]; n = len(s)
        C += [("arms stay long, elbow bend least / most (deg)", (round(min(bends), 1), round(max(bends), 1)), lim["long"][0] < min(bends) and max(bends) < lim["long"][1] and max(bends) - min(bends) < 6), ("sweep of the arms round the shoulder joints (deg)", min(way[:n]) - max(way[n:]), 80 < min(way[:n]) - max(way[n:]) < 115),
              ("hands at eye height at the start, over the shoulder joints (m)", at("hand_up_", A), within(at("hand_up_", A), .08, .28)), ("trunk leans a little and is still, lean least / most, + = forward (deg)", two("lean"), 10 < mn("lean") and mx("lean") < 26 and lean < 1),
              ("the cable pulls from the front and above, off upright, worst (deg)", mx("cable_up"), mx("cable_up") < 36), ("bar in front of the thighs at the end, skin (m); the shorts stand off up to 0.02", Z["bar_leg"], .022 < Z["bar_leg"] < .09), ("bar to the legs, skin, nearest on any frame (m)", mn("bar_leg"), mn("bar_leg") > .022),
              ("bar to the trunk, nearest (m)", mn("bar_trunk"), mn("bar_trunk") > .02), ("knees soft, bend least / most (deg)", two("knee_bend"), 3 < mn("knee_bend") and mx("knee_bend") < 28)]
    else:
        turn = max(float(np.degrees(np.arccos(np.clip(arm(a, x) @ arm(b, x), -1, 1)))) for x in s for a in rows[::6] + [Z] for b in rows)
        C += [("cable off upright, worst (deg)", mx("cable_up"), mx("cable_up") < 12), ("trunk held still, lean least / most, + = forward (deg)", two("lean"), 4 < mn("lean") and mx("lean") < 11 and lean < 1),
              ("upper arms held still, turn in all (deg)", turn, turn < 5.5), ("elbows bent at the start (deg)", at("bend_", A), within(at("bend_", A), 88, 102)), ("hand over the elbow at the start: forearm a little above level (m)", [round(a - b, 4) for a, b in zip(at("hand_up_", A), at("el_up_", A))], within([a - b for a, b in zip(at("hand_up_", A), at("el_up_", A))], 0, .08)),
              ("arms nearly straight at the end, elbow bend (deg)", at("bend_", Z), within(at("bend_", Z), 4, 12)), ("bar in front of the thighs at the end, skin (m); the shorts stand off up to 0.02", Z["bar_leg"], .022 < Z["bar_leg"] < .09), ("bar to the legs, skin, nearest on any frame (m)", mn("bar_leg"), mn("bar_leg") > .022),
              ("bar to the trunk, nearest (m)", mn("bar_trunk"), mn("bar_trunk") > .02), ("knees soft, bend least / most (deg)", two("knee_bend"), 3 < mn("knee_bend") and mx("knee_bend") < 20)]
        if "palm" in lim:
            C += [("palms up at the start: the bar lies over the line of the forearms (m)", A["palm_up"], A["palm_up"] > lim["palm"])]
    if "apart" in lim:
        (a0, a1), (z0, z1) = lim["apart"]; C += [("the two ends of the rope off each other, start / end (m)", (round(A["apart"], 4), round(Z["apart"], 4)), a0 < A["apart"] < a1 and z0 < Z["apart"] < z1),
              ("the rope keeps its length, least / most (m)", two("strand"), mx("strand") - mn("strand") < .001), ("turn of the rope at the fist, most (deg)", mx("rope_turn"), mx("rope_turn") < 70)]
    if "thumbs" in lim:
        (a0, a1), (z0, z1) = lim["thumbs"]; C += [("palms turn up: the thumbs point outward, start / end (deg)", (round(A["thumb_out"], 1), round(Z["thumb_out"], 1)), a0 < A["thumb_out"] < a1 and z0 < Z["thumb_out"] < z1)]
    return C + [("arm pressed into the trunk, deepest (m)", mn("arm_trunk"), mn("arm_trunk") > -.012), ("forearm pressed into the upper arm, deepest (m)", mn("fore_upper"), mn("fore_upper") > -.030),
                ("skin of the heel to the floor or foot plate, least / most (m)", two("heel"), -.004 < mn("heel") and mx("heel") < .002), ("skin of the ball of the foot to the floor or foot plate, least / most (m)", two("ball"), -.004 < mn("ball") and mx("ball") < .002),
                ("no jump: a skin point's step changes from frame to frame at most (m)", jump, jump < .012), ("the way back is slower (s)", (up, down), down > up * 1.2)]


# ---- a cable for each hand, or a rope, standing (27 Dec 2026): flies, raises, rear shoulders. Limits set before measuring ----
# kind "fly": hands apart -> together (or across) in front of the chest; "lateral" / "front" = raises, as in shoulder_checks; "rear" = arms go back and out; "face" = rope to the face.
# up0 / up1 = hand against the shoulder joint at the start / the end, up (m); fwd1 = the same, forward, at the end; lean = trunk forward (deg); from_ = where the cable comes from against the hand at the start (deg over level, least / most)
PULLEYS = {# on a bench between or before pulleys (27 Dec 2026): the body and the bench come from a looked-at recipe; bench parts have the role "bench"
           "fly_bench": dict(kind="bench_fly", up0=(-.05, .25), up1=(.50, .70), lean=(-100, -72), from_=(-75, -15)), "fly_bench_incline": dict(kind="bench_fly", up0=(-.05, .25), up1=(.50, .70), lean=(-70, -42), from_=(-75, -15)),
           "skull_rope": dict(kind="elbow", up0=(-.02, .40), up1=(.48, .70), lean=(-100, -72), from_=(-70, -5), bend0=(85, 130), bend1=(4, 22), el=((-.16, .06), (-.14, .08)), still=.05),
           "rear_seat": dict(kind="rear", up0=(-.66, -.20), up1=(-.14, .08), lean=(45, 80), from_=(-60, 5)),
           "preacher_one": dict(kind="elbow", up0=(-.62, -.30), up1=(-.12, .20), lean=(4, 24), from_=(-88, -15), bend0=(5, 25), bend1=(105, 145), el=((-.04, .10), (.10, .30)), still=.03),
           "fly_high": dict(kind="fly", up0=(-.12, .12), up1=(-.34, -.10), lean=(6, 20), from_=(15, 70)), "fly_low": dict(kind="fly", up0=(-.60, -.35), up1=(.05, .18), lean=(2, 16), from_=(-75, -10)),
           "fly_one": dict(kind="fly", up0=(-.14, .06), up1=(-.18, .04), lean=(-4, 10), from_=(-15, 15), across=.0), "raise_cross": dict(kind="lateral", up0=(-.72, -.50), up1=(-.07, .05), lean=(-4, 8), from_=(-60, 0)),
           "raise_cross_one": dict(kind="lateral", up0=(-.72, -.50), up1=(-.07, .05), lean=(-4, 8), from_=(-60, 0)), "raise_rope": dict(kind="front", up0=(-.72, -.50), up1=(-.07, .05), lean=(-4, 10), from_=(-80, 0)),
           "face_pull": dict(kind="face", up0=(-.05, .30), up1=(.02, .24), lean=(-8, 8), from_=(-15, 15)), "rear_fly": dict(kind="rear", up0=(-.14, .10), up1=(-.09, .07), lean=(-6, 8), from_=(-15, 15)),
           "rear_fly_one": dict(kind="rear", up0=(-.14, .10), up1=(-.09, .07), lean=(-6, 8), from_=(-15, 15)), "raise_front_one": dict(kind="front", up0=(-.72, -.50), up1=(-.07, .05), lean=(-4, 10), from_=(-80, 0)),
           "rear_bent_one": dict(kind="rear", up0=(-.66, -.45), up1=(-.14, .06), lean=(60, 80), from_=(-60, 5)), "raise_y": dict(kind="y", up0=(-.72, -.50), up1=(.30, .54), lean=(-4, 8), from_=(-60, 0)),
           # only the elbow bends (27 Dec 2026): bend0 / bend1 = elbow bend at the start / end (deg), el = place of the elbow against the shoulder joint: (out, forward), still = the elbow moves at most (m)
           "elbow_curl_one": dict(kind="elbow", up0=(-.72, -.45), up1=(-.24, .05), lean=(-4, 8), from_=(-88, -15), bend0=(5, 25), bend1=(105, 145), el=((-.04, .10), (-.06, .14)), still=.09),
           "elbow_push_one": dict(kind="elbow", up0=(-.36, -.08), up1=(-.72, -.45), lean=(2, 14), from_=(20, 85), bend0=(80, 112), bend1=(4, 22), el=((-.04, .10), (-.02, .16)), still=.04),
           "row_cable_one": dict(kind="row", up0=(-.50, -.25), up1=(-.46, -.24), lean=(6, 28), from_=(-55, -10), bend0=(5, 25), bend1=(80, 128)),   # standing, a low pulley in front, the hand comes to the side of the belly (27 Dec 2026)
           # on both knees before a tower (27 Dec 2026)
           "pulldown_kneel_one": dict(kind="pulldown", kneel=True, up0=(.38, .62), up1=(-.16, .06), lean=(-4, 16), from_=(35, 88), bend0=(4, 22), bend1=(100, 145)), "pulldown_kneel": dict(kind="pulldown", kneel=True, up0=(.38, .62), up1=(-.20, .04), lean=(-4, 16), from_=(35, 88), bend0=(4, 22), bend1=(100, 145)),
           "over_rope_kneel": dict(kind="elbow", kneel=True, up0=(-.02, .34), up1=(.34, .62), lean=(8, 24), from_=(-15, 50), bend0=(100, 132), bend1=(4, 22), el=((-.16, .06), (.06, .27)), still=.05),
           "cable_press": dict(kind="press", up0=(-.30, -.08), up1=(-.14, .04), lean=(2, 16), from_=(-25, 25), bend0=(80, 125), bend1=(4, 22)),   # both hands straight forward from beside the chest
           "elbow_cross_one": dict(kind="elbow", up0=(-.24, -.02), up1=(-.72, -.45), lean=(-4, 8), from_=(15, 60), bend0=(100, 130), bend1=(4, 22), el=((.02, .20), (-.02, .18)), still=.04),   # from the other upper chest down to the own hip, elbow down and still, pulley high (27 Dec 2026: with the pulley at shoulder height the cable ran over the throat)
           "over_rope": dict(kind="elbow", up0=(-.02, .34), up1=(.34, .62), lean=(8, 24), from_=(-15, 50), bend0=(100, 132), bend1=(4, 22), el=((-.16, .06), (.06, .27)), still=.05),   # facing away from the tower, the rope behind the head
           "over_one": dict(kind="elbow", up0=(.02, .40), up1=(.48, .74), lean=(-4, 12), from_=(-80, -30), bend0=(100, 135), bend1=(4, 22), el=((-.06, .12), (-.08, .16)), still=.05),   # low pulley behind, the hand behind the head, the elbow points up
           "elbow_kick_one": dict(kind="elbow", up0=(-.50, -.20), up1=(-.25, .08), lean=(60, 80), from_=(-60, 5), bend0=(80, 112), bend1=(4, 22), el=((-.04, .10), (-.34, -.15)), still=.04),   # bent over, the upper arm lies along the trunk
           "elbow_curl_high": dict(kind="elbow", up0=(-.10, .18), up1=(-.05, .36), lean=(-4, 8), from_=(-5, 60), bend0=(5, 25), bend1=(100, 145), el=((.18, .32), (-.06, .14)), still=.05),
           "elbow_curl_behind": dict(kind="elbow", up0=(-.72, -.45), up1=(-.30, .05), lean=(-4, 10), from_=(-60, 20), bend0=(5, 25), bend1=(100, 145), el=((-.04, .10), (-.16, .06)), still=.12)}


def line_gap(a, b, c, d, n=60):
    """least distance between two straight pieces (their middle lines)"""
    a, b, c, d = (np.asarray(v, float) for v in (a, b, c, d)); q = a + (b - a) * np.linspace(0, 1, n)[:, None]; return float(capsule(q, c, d, 0.).min())


def pulley_gap(P, handles, cable=True):
    """points to the handles and, unless switched off, their cables"""
    return np.min([capsule(P, a, b, r) for h in handles for a, b, r, _ in h["parts"]] + ([capsule(P, h["eye"], h["wheel"], .006) for h in handles] if cable else []), 0)


def pulley_frame(P, F, part, fingers, foot, ankle, toe, sets, joints, handles, things, spine, own, foot_r=None):
    """One frame. handles = [{"sides": "L" | "R" | "LR" (rope), "parts": [(point, point, radius, grip)], "eye", "wheel", "at" (hand's centre, a rope: the middle), "dir", "rise" (its plates), "cable" radius}], world values;
    part = whole body, own = {side: that arm and hand}, fingers = {side: {name: points}}, things as in cable_frame, joints = the working arms, foot_r = points of the right foot."""
    r = curl_frame(P, F, part, {}, foot, ankle, toe, sets, joints, weights={}); r.update({k: 9. for k in ("rest_hand", "cable_own", "cable_head", "cable_body", "cable_arm", "handle_head", "handle_body", "handle_machine", "frame_body", "cables", "handles", "arms")}); r["finger_gap"] = r["finger_in"] = -9.
    r["lean"] = trunk_lean(*spine); r["line"] = 0.; r["grip_angle"] = []; ends = []; whole = np.any(list(part.values()), 0); hands = {s: part["hand"] & o for s, o in own.items()}
    if foot_r is not None: r["foot_r"] = [round(float(P[foot_r][:, 2].min()), 4)]
    for i, h in enumerate(handles):
        g = np.min([capsule(P, a, b, q) for a, b, q, k in h["parts"] if k], 0); o = np.min([capsule(P, a, b, q) for a, b, q, k in h["parts"] if not k], 0); w = capsule(P, h["eye"], h["wheel"], h.get("cable", .006)); d = np.minimum(g, o); n = h["sides"]
        for s in n:
            f = {k: float(g[q].min()) for k, q in fingers[s].items()}; v = max(f, key=f.get)
            if f[v] > r["finger_gap"]: r["finger_gap"], r["loose"] = f[v], v + s
            r["finger_in"] = max(r["finger_in"], -min(f.values()), -float(g[hands[s]].min())); r["rest_hand"] = min(r["rest_hand"], float(o[hands[s]].min())); r["cable_own"] = min(r["cable_own"], float(w[own[s]].min()))
        r["cable_head"] = min(r["cable_head"], float(w[part["head"]].min())); r["cable_body"] = min(r["cable_body"], float(w[part["trunk"] | part["leg"]].min())); r["handle_head"] = min(r["handle_head"], float(d[part["head"]].min()))
        for s, m in own.items():
            if s not in n: r["cable_arm"] = min(r["cable_arm"], float(w[m].min())); r["handle_body"] = min(r["handle_body"], float(d[m].min()))
        r["handle_body"] = min(r["handle_body"], float(d[part["trunk"] | part["leg"]].min())); e, u, a = (np.asarray(h[k], float) for k in ("eye", "wheel", "at")); y = (u - a) / np.linalg.norm(u - a); r["line"] = max(r["line"], float(np.linalg.norm(e - a - y * ((e - a) @ y))))
        c = float(np.linalg.norm(u - e)); r[f"out_{i}"], r[f"rise_{i}"] = c, h["rise"]; r["grip_angle"].append(round(float(np.degrees(np.arccos(np.clip((u - e) @ np.asarray(h["dir"], float) / c, -1, 1)))), 1)); r[f"over_{i}"] = float(np.degrees(np.arcsin((u - e)[2] / c))); ends.append((e, u))
        if e[0] * u[0] < 0 and (e + (u - e) * e[0] / (e[0] - u[0]))[1] < min(spine[0][1], spine[1][1]) - .05:   # it runs from one side to the other in front of the body: never near the throat (27 Dec 2026)
            r["cable_cross"] = min(r.get("cable_cross", 9.), float(w[part["head"]].min()))
        for x, z in enumerate(handles[:i]):
            r["cables"] = min(r["cables"], line_gap(*ends[x], e, u) - .012); r["handles"] = min(r["handles"], *[line_gap(a1, b1, a2, b2, 12) - r1 - r2 for a1, b1, r1, _ in z["parts"] for a2, b2, r2, _ in h["parts"]])
            for k, (g1, g2) in enumerate(((z, ends[-1]), (h, ends[x]))): r["handles"] = min(r["handles"], *[line_gap(a1, b1, *g2, 20) - r1 - .006 for a1, b1, r1, _ in g1["parts"]])   # a handle to the other cable
        for nm, role, shape, M, s in things:
            q = np.concatenate([np.asarray(a, float) + (np.asarray(b, float) - a) * np.linspace(0, 1, 6)[:, None] for a, b, *_ in h["parts"]]); r["handle_machine"] = min(r["handle_machine"], float({"box": box, "cyl": cyl}[shape](q, M, s).min()))
    for nm, role, shape, M, s in things:
        q = float({"box": box, "cyl": cyl}[shape](P[whole], M, s).min())
        if role == "bench":   # the body lies or sits on it; only the cable keeps away
            r["bench_body"] = min(r.get("bench_body", 9.), q); r["bench_cable"] = min([r.get("bench_cable", 9.)] + [float({"box": box, "cyl": cyl}[shape](e + (u - e) * np.linspace(0, 1, 40)[:, None], M, s).min()) for e, u in ends]); continue
        if q < r["frame_body"]: r["frame_body"], r["frame_part"] = q, nm
    down = np.zeros(len(P), bool); down[foot] = True; r["foot_low"] = float(P[foot][:, 2].min())
    if foot_r is not None: down[foot_r] = True
    r["knee_low"] = float(P[part["leg"] & ~down][:, 2].min())   # on the knees: the skin under them
    A, B = (P[own[s]][::4] for s in "LR"); r["arms"] = min(float(np.sqrt(((A[i:i + 200, None] - B[None]) ** 2).sum(2)).min()) for i in range(0, len(A), 200))
    return r


def pulley_checks(rows, start, end, jump, up, down, move, sides="LR"):
    """up, down = seconds of the way to "end" and back; sides = the hands that work"""
    mx = lambda k: max(r[k] for r in rows); mn = lambda k: min(r[k] for r in rows); two = lambda k: (round(mn(k), 4), round(mx(k), 4)); A, Z = rows[start], rows[end]; lim = PULLEYS[move]; kind = lim["kind"]; s = [x for x in sides if "bend_" + x in A]; n = [i for i in range(2) if f"out_{i}" in A]
    at = lambda k, r: [round(r[k + x], 4) for x in s]; within = lambda v, a, b: all(a < x < b for x in v); every = lambda k: [mn(k + x) for x in s] + [mx(k + x) for x in s]; rnd = lambda v, k=4: [round(x, k) for x in v]
    rise = max(abs(r[f"rise_{i}"] - A[f"rise_{i}"] - (r[f"out_{i}"] - A[f"out_{i}"])) for r in rows for i in n); way_ = [mx(f"rise_{i}") - A[f"rise_{i}"] for i in n]; ang = [a for r in rows for a in r["grip_angle"]]; over = [round(A[f"over_{i}"], 1) for i in n]; rope = move in ("raise_rope", "face_pull", "over_rope", "skull_rope", "over_rope_kneel", "pulldown_kneel")
    C = [("rest of the handle to its hand, nearest (m)", mn("rest_hand"), mn("rest_hand") > .001), ("cable to its own hand and arm, nearest (m)", mn("cable_own"), mn("cable_own") > .005), ("cable to the head, nearest (m)", mn("cable_head"), mn("cable_head") > .06),
         ("cable to trunk and legs, nearest (m); the shorts stand off up to 0.02", mn("cable_body"), mn("cable_body") > (.025 if move == "raise_rope" else .02)), ("handle to the head, nearest (m)", mn("handle_head"), mn("handle_head") > .03), ("handle to trunk, legs and the other arm, nearest (m)", mn("handle_body"), mn("handle_body") > .02),
         ("eye off the line hand - wheel, worst (m)", mx("line"), mx("line") < .001), ("plates rise as much as the cable is pulled, worst (m)", rise, rise < .001), ("way of the plates, each cable (m)", rnd(way_), min(way_) > .25), ("plates never under their rest (m)", min(mn(f"rise_{i}") for i in n), min(mn(f"rise_{i}") for i in n) > -.001),
         ("frame to the body, nearest (m)", mn("frame_body"), mn("frame_body") > .05), ("handle to the machine, nearest (m)", mn("handle_machine"), mn("handle_machine") > .05), ("the cable comes from the right height, over level at the start (deg)", over, within(over, *lim["from_"])),
         ("trunk lean least / most, + = forward (deg)", two("lean"), lim["lean"][0] < mn("lean") and mx("lean") < lim["lean"][1] and mx("lean") - mn("lean") < 3), ("arms and hands of the two sides, nearest (m)", mn("arms"), mn("arms") > .008)]
    if "bench_body" in A: C += [("body on the bench, deepest (m)", mn("bench_body"), -.035 < mn("bench_body") and mx("bench_body") < .004), ("cable to the bench, nearest (m)", mn("bench_cable"), mn("bench_cable") > .03)]
    if max(A[f"rise_{i}"] for i in n) > .001: q = [A[f"rise_{i}"] for i in n]; C += [("plates already off their rest at the start (m)", rnd(q), within(q, .05, .08))]   # recipe with "lift0": the lifter has stepped out (27 Dec 2026)
    if any("cable_cross" in r for r in rows): v = min(r.get("cable_cross", 9.) for r in rows); C += [("cable that crosses in front of the body, to the neck and head, nearest (m)", v, v > .09)]
    if not rope: C += [("cable against the grip, least / most (deg)", (min(ang), max(ang)), 60 <= min(ang) and max(ang) <= 120)]
    if len(n) == 2: C += [("cable to the other cable, nearest (m)", mn("cables"), mn("cables") > .01), ("handle to the other handle and its cable, nearest (m)", mn("handles"), mn("handles") > .01)]
    if len(s) == 1 or move in ("rear_fly", "rear_seat", "raise_cross", "raise_y"): C += [("cable to the other arm, nearest (m)", mn("cable_arm"), mn("cable_arm") > .02)]
    C += [("hand against the shoulder joint at the start, up (m)", at("hand_up_", A), within(at("hand_up_", A), *lim["up0"])), ("hand against the shoulder joint at the end, up (m)", at("hand_up_", Z), within(at("hand_up_", Z), *lim["up1"]))]
    even = max(mx("bend_" + x) - mn("bend_" + x) for x in s)
    if kind == "fly":
        C += [("elbows a little bent and even, all frames (deg)", rnd(every("bend_"), 1), within(every("bend_"), 10, 30) and even < 10), ("hands in front of the chest at the end, forward of the shoulder joint (m)", at("hand_fwd_", Z), min(at("hand_fwd_", Z)) > .35)]
        C += [("hands together at the end, off the middle line (m)", at("hand_past_", Z), within(at("hand_past_", Z), -.08, 0) if "across" not in lim else min(at("hand_past_", Z)) > lim["across"]), ("arms open at the start, hand out from the shoulder joint (m)", at("hand_out_", A), min(at("hand_out_", A)) > (.40 if move != "fly_low" else .22)),
              ("hand hardly in front of the shoulder joint at the start: a stretch (m)", at("hand_fwd_", A), max(at("hand_fwd_", A)) < .15)]
    elif kind == "bench_fly":
        C += [("elbows a little bent and even, all frames (deg)", rnd(every("bend_"), 1), within(every("bend_"), 5, 35) and even < 22), ("hands together at the end, off the middle line (m)", at("hand_past_", Z), within(at("hand_past_", Z), -.09, 0)), ("arms open at the start, hand out from the shoulder joint (m)", at("hand_out_", A), min(at("hand_out_", A)) > .45),
              ("hands over the shoulder line at both ends, along the floor (m)", (at("hand_fwd_", A), at("hand_fwd_", Z)), within(at("hand_fwd_", A) + at("hand_fwd_", Z), -.12, .16))]
    elif kind in ("lateral", "front"):
        far = "hand_out_" if kind == "lateral" else "hand_fwd_"
        C += [("elbow bend stays small and even, all frames (deg)", rnd(every("bend_"), 1), within(every("bend_"), 5, 28) and even < 10), ("hand never higher than at the shoulder joint + 5 cm (m)", max(mx("hand_up_" + x) for x in s), max(mx("hand_up_" + x) for x in s) < .05), ("arm goes out to the " + ("side" if kind == "lateral" else "front") + " (m)", at(far, Z), min(at(far, Z)) > .45),
              ("elbow not under the hand at the top (m)", [round(a - b, 4) for a, b in zip(at("el_up_", Z), at("hand_up_", Z))], min(a - b for a, b in zip(at("el_up_", Z), at("hand_up_", Z))) > -.03)]
        if kind == "lateral": C += [("hands in front of the thighs at the start, past the shoulder joint toward the middle (m)", at("hand_out_", A), max(at("hand_out_", A)) < 0)]
    elif kind == "y":
        C += [("elbow bend stays small and even, all frames (deg)", rnd(every("bend_"), 1), within(every("bend_"), 5, 28) and even < 10), ("hands in front of the thighs at the start, past the shoulder joint toward the middle (m)", at("hand_out_", A), max(at("hand_out_", A)) < 0),
              ("a wide Y at the top: hand out from the shoulder joint (m)", at("hand_out_", Z), within(at("hand_out_", Z), .22, .46)), ("hands above the head, a little in front (m)", at("hand_fwd_", Z), within(at("hand_fwd_", Z), -.05, .25))]
    elif kind == "elbow":
        spread = max(mx(k + x) - mn(k + x) for x in s for k in ("el_out_", "el_fwd_", "el_up_")); go, gf = lim["el"]
        C += [("elbow bend at the start (deg)", rnd(at("bend_", A), 1), within(at("bend_", A), *lim["bend0"])), ("elbow bend at the end (deg)", rnd(at("bend_", Z), 1), within(at("bend_", Z), *lim["bend1"])), ("the elbow stays in its place, moves at most (m)", round(spread, 4), spread < lim["still"]),
              ("elbow out from the shoulder joint, least / most (m)", rnd(every("el_out_")), within(every("el_out_"), *go)), ("elbow forward of the shoulder joint, least / most (m)", rnd(every("el_fwd_")), within(every("el_fwd_"), *gf))]
    elif kind == "press":
        C += [("elbow bend at the start (deg)", rnd(at("bend_", A), 1), within(at("bend_", A), *lim["bend0"])), ("arms nearly straight at the end, elbow bend (deg)", rnd(at("bend_", Z), 1), within(at("bend_", Z), *lim["bend1"])), ("hands beside the chest at the start, forward of the shoulder joint (m)", at("hand_fwd_", A), within(at("hand_fwd_", A), .10, .30)),
              ("arms straight forward at the end, hand forward of the shoulder joint (m)", at("hand_fwd_", Z), min(at("hand_fwd_", Z)) > .48), ("hands in front of the shoulders at the end, out from the shoulder joint (m)", at("hand_out_", Z), within(at("hand_out_", Z), -.12, .06)), ("elbows under the shoulders at the start (m)", at("el_up_", A), within(at("el_up_", A), -.27, -.08))]
    elif kind == "pulldown":
        C += [("arm long at the start, elbow bend (deg)", rnd(at("bend_", A), 1), within(at("bend_", A), *lim["bend0"])), ("elbow bend at the end (deg)", rnd(at("bend_", Z), 1), within(at("bend_", Z), *lim["bend1"])), ("the elbow comes down beside the body, over the shoulder joint at the end (m)", at("el_up_", Z), max(at("el_up_", Z)) < -.16),
              ("elbow close to the side at the end, out from the shoulder joint (m)", at("el_out_", Z), within(at("el_out_", Z), -.06, .17)), ("the hand ends in front of the shoulder, forward of the shoulder joint (m)", at("hand_fwd_", Z), within(at("hand_fwd_", Z), .06, .30))]
    elif kind == "row":
        C += [("arm long at the start, elbow bend (deg)", rnd(at("bend_", A), 1), within(at("bend_", A), *lim["bend0"])), ("elbow bend at the end (deg)", rnd(at("bend_", Z), 1), within(at("bend_", Z), *lim["bend1"])), ("arm reaches forward at the start, hand forward of the shoulder joint (m)", at("hand_fwd_", A), min(at("hand_fwd_", A)) > .36),
              ("the elbow goes behind the body, forward of the shoulder joint at the end (m)", at("el_fwd_", Z), max(at("el_fwd_", Z)) < -.12), ("elbow close to the side, out from the shoulder joint, all frames (m)", rnd(every("el_out_")), within(every("el_out_"), -.10, .13)), ("the hand ends beside the belly, forward of the shoulder joint (m)", at("hand_fwd_", Z), within(at("hand_fwd_", Z), -.06, .16))]
    elif kind == "rear":
        C += [("elbows a little bent and even, all frames (deg)", rnd(every("bend_"), 1), within(every("bend_"), 5, 32) and even < 14), ("arms crossed at the start, hand past the middle line (m)", at("hand_past_", A), min(at("hand_past_", A)) > .02), ("arms in line with the body at the end, hand forward of the shoulder joint (m)", at("hand_fwd_", Z), within(at("hand_fwd_", Z), -.12, .10)), ("arms out to the side at the end (m)", at("hand_out_", Z), min(at("hand_out_", Z)) > .45)]
    else:
        C += [("arms long at the start, elbow bend (deg)", at("bend_", A), within(at("bend_", A), 5, 25)), ("elbows high at the end, over the shoulder joint (m)", at("el_up_", Z), within(at("el_up_", Z), -.05, .12)), ("elbows out to the side at the end (m)", at("el_out_", Z), min(at("el_out_", Z)) > .17),
              ("rope ends beside the ears at the end: hand off the middle line (m)", [round(-v, 4) for v in at("hand_past_", Z)], within([-v for v in at("hand_past_", Z)], .13, .30)), ("hands beside the ears, forward of the shoulder joint (m)", at("hand_fwd_", Z), within(at("hand_fwd_", Z), -.02, .20))]
    if rope: C += [("the rope keeps its length, least / most (m)", two("strand"), mx("strand") - mn("strand") < .001), ("turn of the rope at the fist, most (deg)", mx("rope_turn"), mx("rope_turn") < 70)]
    knees = lim.get("kneel")
    if knees: C += [("skin of the knees to the floor, least / most (m)", two("knee_low"), -.004 < mn("knee_low") and mx("knee_low") < .003), ("skin of the feet to the floor, least / most (m)", two("foot_low"), -.004 < mn("foot_low") and mx("foot_low") < .004)]
    if "foot_r" in A and not knees: v = [r["foot_r"][0] for r in rows]; C += [("skin of the right foot to the floor, least / most (m)", (min(v), max(v)), -.004 < min(v) and max(v) < .002)]
    return C + [("arm pressed into the trunk, deepest (m)", mn("arm_trunk"), mn("arm_trunk") > -.012), ("forearm pressed into the upper arm, deepest (m)", mn("fore_upper"), mn("fore_upper") > -.030),
                *([] if knees else [("skin of the heel to the floor, least / most (m)", two("heel"), -.004 < mn("heel") and mx("heel") < .002), ("skin of the ball of the foot to the floor, least / most (m)", two("ball"), -.004 < mn("ball") and mx("ball") < .002)]),
                ("no jump: a skin point's step changes from frame to frame at most (m)", jump, jump < .012), ("the way back is slower (s)", (up, down), down > up * 1.2)]


# ---- leg machines (25 Dec 2026): the feet (leg press) or the shins (leg extension) lead, the machine follows them; the body lies still on its pads ----

# what differs per move, set from coaching knowledge before any measuring: knee bend at the start and at the end (deg); press: belly into thigh at most (m)
PRESSES = {"leg_press": ((9.5, 15.5), (89, 101), .065)}
EXTENSIONS = {"leg_extension": ((89, 101), (4.5, 10.5))}
LEGS = (*PRESSES, *EXTENSIONS)
MOVING = ("foot", "slide", "load", "shin")   # roles of the parts that move; "rail" (slide runs on it) and "pivot" (load turns on it) are touched on purpose


# ---- pull-ups: the bar stands still, the body goes up and down (26 Dec 2026) ----
# out = hands from the middle (m), tuck = upper arm off the trunk's down line at the top (deg), fore = forearm off upright at the top (deg)
PULLS = {"pull_up": dict(out=(.26, .34), tuck=(10, 50), fore=30), "chin_up": dict(out=(.17, .25), tuck=(0, 40), fore=30, front=True), "wide_pull_up": dict(out=(.40, .50), tuck=(25, 70), fore=40),
         "neutral_pull_up": dict(out=(.17, .30), tuck=(0, 45), fore=30, between=True), "weighted_pull_up": dict(out=(.26, .34), tuck=(10, 50), fore=30, weight=True),
         "weighted_chin_up": dict(out=(.17, .25), tuck=(0, 40), fore=30, front=True, weight=True)}


def chin_point(rest, head):
    """number of the chin's skin point: the furthest forward and down on the middle of the head"""
    i = np.where(head & (np.abs(rest[:, 0]) < .03))[0]; return int(i[(-rest[i, 1] - rest[i, 2]).argmax()])


def pull_frame(P, F, part, fingers, foot, chin, sets, joints, bar, c, things, spine, root, leg):
    """One frame. things = [(name, role, shape, matrix, size)]: the frame, and role "weight" = the plate on the belt; joints = {side: (shoulder, elbow, wrist, hand)}, leg = (knee, ankle), left."""
    d = handle_gap(P, c, bar); g = handle_gap(P, c, bar, True); N = normals(P, F); f = {k: float(g[i].min()) for k, i in fingers.items()}; root = np.asarray(root, float); c = np.asarray(c, float)
    r = {"bar_" + k: float(d[part[k]].min()) for k in ("trunk", "head", "arm", "leg")}; r.update(finger_gap=max(f.values()), loose=max(f, key=f.get), finger_in=-float(d[part["hand"]].min()))
    for k in ("arm_trunk", "fore_upper"): r[k] = min(small_gap(P, N, *v[k]) for v in sets.values())
    body = np.any([part[k] for k in ("trunk", "head", "arm", "leg", "hand")], 0); r["frame_body"], r["frame_part"], r["weight_body"], r["weight_low"] = 9., "", 9., 9.
    for nm, role, shape, M, s in things:
        if shape not in ("box", "cyl") or role == "belt": continue
        q = float({"box": box, "cyl": cyl}[shape](P[body], M, s).min())
        if role == "weight": r["weight_body"] = min(r["weight_body"], q); r["weight_low"] = float(M[2, 3] - max(s))
        elif q < r["frame_body"]: r["frame_body"], r["frame_part"] = q, nm
    a, b_ = (np.asarray(v, float) for v in spine); u = (b_ - a) / np.linalg.norm(b_ - a); r["lean"] = float(np.degrees(np.arctan2(u[1], u[2])))
    r.update(foot_low=float(P[foot][:, 2].min()), chin_over=float(P[chin, 2] - c[2]), root_y=float(root[1]), root_z=float(root[2]), still=float(np.linalg.norm(np.asarray(leg[1], float) - root)), knee_y=float(leg[0][1] - root[1]), bar_y=float(c[1]), bar_z=float(c[2]))
    r["chest_line"] = float(shaft(P[part["trunk"]], c, bar.get("r", .016)).min())   # parallel handles: the chest comes up between them, so it is measured to the line from hand to hand
    for s, v in joints.items():
        S, E, W, H = (np.asarray(x, float) for x in v); v1, v2 = (E - S) / np.linalg.norm(E - S), (W - E) / np.linalg.norm(W - E); dg = lambda x: float(np.degrees(np.arccos(np.clip(x, -1, 1))))
        r["bend_" + s], r["tuck_" + s], r["fore_" + s], r["hand_out_" + s], r["el_front_" + s] = dg(v1 @ v2), dg(-(v1 @ u)), dg(abs(v2[2])), float(abs(H[0])), float(S[1] - E[1])
    return r


def pull_checks(rows, start, end, jump, up, down, move):
    mx = lambda k: max(r[k] for r in rows); mn = lambda k: min(r[k] for r in rows); sp = lambda k: mx(k) - mn(k); L = PULLS[move]; A, Z = rows[start], rows[end]; s = [x for x in "LR" if "bend_" + x in A]
    a = lambda k, r: [round(r[k + x], 3) for x in s]; ok = lambda v, lo, hi: all(lo < x < hi for x in v); half = rows[(start + end) // 2]
    C = [("hang: arms nearly straight, elbow bend (deg)", a("bend_", A), ok(a("bend_", A), 5, 15.5)), ("top: elbows well bent (deg)", a("bend_", Z), ok(a("bend_", Z), 100, 150)), ("top: chin over the bar (m)", Z["chin_over"], .01 < Z["chin_over"] < .20), ("hang: chin under the bar (m)", A["chin_over"], A["chin_over"] < -.15),
         ("top: bar in front of the upper chest (m)", Z["bar_trunk"], .002 < Z["bar_trunk"] < .06), ("bar to the trunk, nearest (m)", mn("bar_trunk"), mn("bar_trunk") > .002), ("bar to the head, nearest (m); the hair stands off about 0.02", mn("bar_head"), mn("bar_head") > .03), ("bar to arm and leg, nearest (m)", min(mn("bar_arm"), mn("bar_leg")), min(mn("bar_arm"), mn("bar_leg")) > .005),
         ("top: upper arms down beside the body, off the trunk (deg)", a("tuck_", Z), ok(a("tuck_", Z), *L["tuck"])), ("top: forearm off upright (deg)", a("fore_", Z), ok(a("fore_", Z), -1, L["fore"])), ("hands from the middle (m)", a("hand_out_", Z), ok(a("hand_out_", Z), *L["out"])),
         ("bar moves (m)", max(sp("bar_y"), sp("bar_z")), max(sp("bar_y"), sp("bar_z")) < .002), ("body forward or back in all (m)", sp("root_y"), sp("root_y") < .03), ("body goes up (m)", sp("root_z"), .35 < sp("root_z") < .75), ("legs still under the body (m)", max(sp("still"), sp("knee_y")), max(sp("still"), sp("knee_y")) < .01),
         ("trunk leans back, least / most (deg)", (round(mn("lean"), 1), round(mx("lean"), 1)), 0 < mn("lean") and mx("lean") < 25 and sp("lean") < 10), ("feet over the floor, nearest (m)", mn("foot_low"), mn("foot_low") > .05), ("frame to the body, nearest (m)", mn("frame_body"), mn("frame_body") > .04),
         ("arm pressed into the trunk, deepest (m)", mn("arm_trunk"), mn("arm_trunk") > -.012), ("forearm pressed into the upper arm, deepest (m)", mn("fore_upper"), mn("fore_upper") > -.030), ("no jump: a skin point's step changes from frame to frame at most (m)", jump, jump < .012), ("lowering is slower than the lift (s)", (up, down), .8 <= up <= 1.3 and 1.4 <= down <= 2.2)]
    if L.get("between"): C[4] = ("top: chest level with the hands, in front of it (+) or past them (m)", Z["chest_line"], -.05 < Z["chest_line"] < .06)
    if L.get("front"): C.append(("half-way: elbows in front of the shoulders (m)", a("el_front_", half), ok(a("el_front_", half), .05, .4)))
    if L.get("weight"): C += [("plate to the body, nearest (m); the shorts stand off up to 0.02", mn("weight_body"), mn("weight_body") > .022), ("plate over the floor, nearest (m)", mn("weight_low"), mn("weight_low") > .05)]
    return C


# PUSH-UPS (26 Dec 2026): the hands stand flat and still, the body turns about the toes (or the knees). All limits set before measuring, from coaching knowledge.
# out = middle of the hand outside the shoulder joint, on each side (m); flare = upper arm open from the trunk at the bottom (deg); to = where the straight body ends;
# hands / feet = "bench": they stand on a bench (part role "seat"); chest = over the floor at the bottom (m): head down the face is the lowest part, so the chest stops higher (set before measuring);
# diamond: thumbs and first fingers of both hands meet at the middle line, the chest comes down to the hands (which are 4.7 cm thick)
# fore = the forearm at the bottom, off upright at most (deg): the hands stand beside the chest, not beside the face (27 Dec 2026, expert-chest-press.jsonl and expert-arms.jsonl)
PUSHES = {"push_up": dict(out=(.03, .10), flare=(35, 58), fore=20), "wide_push_up": dict(out=(.12, .20), flare=(35, 52), fore=25), "close_push_up": dict(out=(-.05, .0), flare=(0, 32), fore=25),
          "knee_push_up": dict(out=(-.03, .06), flare=(25, 58), to="knee"), "decline_push_up": dict(out=(.03, .10), flare=(35, 58), feet="bench", chest=(.02, .08), fore=20), "incline_push_up": dict(out=(.03, .10), flare=(35, 58), hands="bench"),
          "deficit_push_up": dict(out=(.05, .14), flare=(35, 62), hands="bench", deficit=True, chest=(.02, .06)),   # hands on two blocks (27 Dec 2026, set before measuring): the chest is measured over the FLOOR and goes lower than the hands
          "diamond_push_up": dict(out=(-.15, -.06), flare=(0, 40), diamond=True, chest=(.02, .07))}


def push_frame(P, F, rest, top, sets, joints, pts, things, move):
    """One frame. top = the bone of each skin point; joints = {"L": (shoulder, elbow, wrist, middle of the hand)}; pts = {"hip", "knee", "ankle", "low" (spine05), "neck", "head"}: joints of the left half;
    things = [(name, role, matrix, size)] of the bench or nothing"""
    Q = PUSHES[move]; top = np.asarray(top).astype(str); on = lambda *p: np.any([np.char.startswith(top, q) for q in p], 0); left = rest[:, 0] >= -1e-6; p = {k: np.asarray(v, float) for k, v in pts.items()}; S, E, Wr, H = (np.asarray(v, float) for v in joints["L"][:4])
    top_z = max([M[2][3] + s[2] / 2 for _, role, M, s in things if role == "seat"], default=0.); hz = top_z if Q.get("hands") else 0.; fz = top_z if Q.get("feet") else 0.; seat = next(((np.asarray(M, float), s) for _, role, M, s in things if role == "seat"), None)
    under = lambda bench: box(P, *seat) if bench else P[:, 2]; hand = on("wrist", "metacarpal", "finger") & left; g = under(Q.get("hands")); foot = on("foot", "toe") & left; toe = on("toe") & left; trunk = on("spine", "breast", "root", "pelvis", "clavicle", "shoulder"); head = on("head", "neck", "jaw", "eye", "tongue", "oris", "risorius", "levator", "orbic", "tempor", "special")
    leg = on("upperleg", "lowerleg"); fg = under(Q.get("feet")); N = normals(P, F); d = lambda a: float(np.degrees(np.arccos(np.clip(a, -1, 1)))); u = lambda v: v / np.linalg.norm(v)
    d_ = u(p["low"] - p["neck"]); nrm = np.cross(d_, [1., 0, 0]); sh = p["neck"] + d_ * .107 + nrm * .008 * np.sign(nrm @ (p["head"] - p["neck"]))   # the trunk at shoulder height (the joint itself moves with the shoulder blade)
    e = p[Q.get("to", "ankle")]; a, z, h = sh[1:], e[1:], p["hip"][1:]; ln = u(z - a); sag = float((h - a)[0] * -ln[1] + (h - a)[1] * ln[0]); sag *= 1 if ln[0] > 0 else -1   # + = hips over the line
    f = (E - S) - nrm * ((E - S) @ nrm); chest = trunk & (rest[:, 2] > 1.20); r = {"fore": d(u(E - Wr) @ np.array([0, 0, 1.])), "face_front": float(H[1] - P[head, 1].mean()), "arms_out": float(H[0] - S[0]), "over": float(S[1] - H[1]), "bend_p": d(u(E - S) @ u(Wr - E)), "flare": d(u(f) @ d_), "back": d(u(Wr - E) @ u(P[on("finger3-1") & left].mean(0) * [1, 1, 0] - Wr * [1, 1, 0])), "sag": sag, "slope": float(np.degrees(np.arcsin(-ln[1]))),
      "leg_bend": d(u(p["knee"] - p["hip"]) @ u(p["ankle"] - p["knee"])), "chest": float(g[chest].min()), "low_trunk": float(P[trunk, 2].min()), "face": float(min(P[head, 2].min(), g[head].min())), "elbow_z": float(E[2] - hz), "head_line": d(u(p["head"] - p["neck"]) @ -d_),
      "flat_far": float(max(g[on(q) & left].min() for q in ("metacarpal", "finger1", "finger2", "finger3", "finger4", "finger5"))), "flat_in": -float(g[hand].min()), "toe_low": float(fg[toe].min()), "foot_low": float(fg[foot].min()), "leg_low": float(P[leg, 2].min()),
      "hand_at": [float(v) for q in (hand,) for v in P[q].mean(0)], "toe_at": [float(v) for v in P[toe & (rest[:, 1] < -.19)].mean(0)] if not Q.get("to") else [float(v) for v in p["knee"][:2]], "bar_trunk": 0.}
    A, B = P[hand & (rest[:, 0] > 0)], P[trunk & left & (P[:, 2] < hz + .15)]; r["hand_body"] = min((float(np.linalg.norm(B[:, None] - A[i:i + 200][None], axis=2).min()) for i in range(0, len(A), 200)), default=9.) if len(B) else 9.
    r["knee_low"] = float(P[leg & (np.abs(rest[:, 2] - .52) < .12), 2].min()); r.update({k: small_gap(P, N, *v) for k, v in sets["L"].items()})
    if Q.get("deficit"): r["chest"] = float(P[chest, 2].min()); r["below"] = hz - r["chest"]
    mat = max([M[2][3] + s[2] / 2 for _, role, M, s in things if role == "mat"], default=0.); r["knee_low"] -= mat; things = [t for t in things if t[1] != "mat"]   # a thin mat under the knees only: the knees lie on it
    if Q.get("diamond"):
        r.update(thumb_mid=float(P[on("finger1") & left, 0].min()), index_mid=float(P[on("finger2") & left, 0].min()))
    if things:
        far = np.min([box(P, np.asarray(M, float), s) for _, _, M, s in things], 0); free = left & (trunk | head | leg | on("upperarm", "lowerarm01") | (foot if Q.get("hands") else hand)); r["bench_free"] = float(far[free].min())
    return r


def push_mat(cloth, things):
    """how near the shorts come to the mat under the knees or to the bench (nothing without one)"""
    d = [float(box(cloth, np.asarray(M, float), s).min()) for _, role, M, s in things if role in ("mat", "seat")]
    return {"cloth_mat": min(d)} if d else {}


def push_checks(rows, start, end, jump, up, down, move):
    """up = seconds down to the floor (toward "end"), down = seconds back up"""
    Q = PUSHES[move]; mx = lambda k: max(r[k] for r in rows if k in r); mn = lambda k: min(r[k] for r in rows if k in r); two = lambda k: (round(mn(k), 4), round(mx(k), 4)); s, e = rows[start], rows[end]; inn = lambda k, a, b: (two(k), a <= mn(k) and mx(k) <= b)
    move_ = lambda k: max(float(np.linalg.norm(np.array(r[k]) - rows[0][k])) for r in rows); knee = Q.get("to") == "knee"
    C = [("body one line: hips over the line shoulder - " + Q.get("to", "ankle") + ", least / most (m)", *inn("sag", -.03, .03)), ("hips still against that line (m)", mx("sag") - mn("sag"), mx("sag") - mn("sag") < .012), ("head in line with the back (deg off)", *inn("head_line", 0, 32)),
         ("hands do not move (m)", move_("hand_at"), move_("hand_at") < .001), ("palm and every finger on the floor or bench, farthest (m)", mx("flat_far"), mx("flat_far") < .003), ("hand in the floor or bench, deepest (m)", mx("flat_in"), mx("flat_in") < .003), ("wrist: hand on the floor bent back from the forearm, worst (deg)", mx("back"), mx("back") < 92),
         ("hands outside the shoulder joint (m)", *inn("arms_out", *Q["out"])), ("top: elbow bend (deg)", s["bend_p"], 5 <= s["bend_p"] <= 12), ("top: shoulders over the hands, behind = + (m)", s["over"], abs(s["over"]) < .04), ("bottom: chest over the floor or bench (m)", e["chest"], Q.get("chest", (.02, .05))[0] <= e["chest"] <= Q.get("chest", (.02, .05))[1]), ("bottom: elbow bend (deg)", e["bend_p"], 75 <= e["bend_p"] <= 135),
         ("bottom: upper arm open from the trunk (deg)", e["flare"], Q["flare"][0] <= e["flare"] <= Q["flare"][1]), ("face free of floor and bench, nearest (m)", mn("face"), mn("face") > .02), ("trunk free of the floor, nearest (m)", mn("low_trunk"), mn("low_trunk") > .018), ("elbow over the floor or bench (m)", mn("elbow_z"), mn("elbow_z") > .06),
         ("chest free of the hands, nearest (m)", mn("hand_body"), mn("hand_body") > .006), ("arm not in the trunk, deepest (m)", mn("arm_trunk"), mn("arm_trunk") > -.012), ("forearm not in the upper arm, deepest (m)", mn("fore_upper"), mn("fore_upper") > -.012), ("goes down (s)", up, 1.3 <= up <= 1.8), ("comes up (s)", down, .8 <= down <= 1.3), ("no pop, biggest change of step (m)", jump, jump < .004)]
    if knee:
        C += [("knees do not slide on the floor (m)", move_("toe_at"), move_("toe_at") < .001), ("knee skin on the floor, least / most (m)", *inn("knee_low", -.008, .003)), ("feet up, off the floor (m)", mn("foot_low"), mn("foot_low") > .05), ("knee bent (deg)", *inn("leg_bend", 15, 90))]
    else:
        C += [("toes do not move (m)", move_("toe_at"), move_("toe_at") < .002), ("skin of the toes on the floor or bench, least / most (m)", *inn("toe_low", -.004, .003)), ("legs straight, knee bend (deg)", *inn("leg_bend", 1, 10)), ("legs free of the floor, nearest (m)", mn("leg_low"), mn("leg_low") > .03)]
    if Q.get("diamond"):
        C += [("thumbs meet: from the middle line, least / most (m)", *inn("thumb_mid", 0, .006)), ("first fingers meet: from the middle line, least / most (m)", *inn("index_mid", 0, .006)), ("bottom: chest comes to the hands (m)", e["hand_body"], e["hand_body"] < .025)]
    if "fore" in Q:
        C += [("bottom: forearm off upright (deg)", e["fore"], e["fore"] <= Q["fore"]), ("bottom: the chest comes down between the hands, the head in front of them: middle of the head in front of the hand (m)", e["face_front"], e["face_front"] > .10)]
    if Q.get("deficit"):
        C.append(("bottom: chest lower than the hands (m)", e["below"], e["below"] > .04))
    if "bench_free" in rows[0]:
        C.append(("body free of the bench, nearest (m)", mn("bench_free"), mn("bench_free") > .015))
    if any("cloth_low" in r for r in rows):   # the shorts stand off the skin: they may lie on the floor, not go through it
        C.append(("shorts over the floor, lowest (m)", mn("cloth_low"), mn("cloth_low") > -.003))
    if any("cloth_mat" in r for r in rows):
        C.append(("shorts free of the mat or bench, nearest (m)", mn("cloth_mat"), mn("cloth_mat") > -.003))
    if any("shoe" in r for r in rows):
        C.append(("lowest point of the shoes over the floor or bench, least / most (m)", *inn("shoe", *((.03, 9.) if knee else (-.008, .008)))))
    return C


# ---- hip lifts face up: glute bridge on the floor, hip thrust with the upper back on a bench (26 Dec 2026) ----
# knee = bend at the top (deg; on the floor the trunk rises about 25 degrees, so upright shins bend the knee about 115), rise = line shoulder - knee over level at the top (deg), low = skin of the hips over the floor at the bottom (m)
_FLOOR = dict(knee=(90, 120), rise=(15, 32), low=(-.004, .03)); _BENCH = dict(knee=(80, 100), rise=(-6, 6), low=(.005, .10), bench=True)
THRUSTS = {"bridge": dict(_FLOOR), "thrust": dict(_BENCH, load="bar"), "bridge_bar": dict(_FLOOR, load="bar"), "thrust_db": dict(_BENCH, load="db"), "bridge_one": dict(_FLOOR, one=True), "thrust_one": dict(_BENCH, one=True, hips=True)}   # hips = the empty hands lie on the belly just over the hips
PAD_SOFT = .022   # the soft round pad gives way at most this much where the bar lies in the fold of the hips


def thrust_frame(P, F, rest, top, sets, joints, pts, things, move, bar=None, c=None):
    """One frame. top = the bone of each skin point; joints = {"L": (shoulder, elbow, wrist, middle of the hand)}; pts = {"hip", "knee", "ankle" (left), "hip_R", "knee_R", "ankle_R", "low" (spine05), "neck", "head"};
    things = [(name, role, matrix, size)] of the bench or nothing; bar, c = the recipe's bar and its middle"""
    Q = THRUSTS[move]; top = np.asarray(top).astype(str); on = lambda *p: np.any([np.char.startswith(top, q) for q in p], 0); left = rest[:, 0] >= -1e-6; p = {k: np.asarray(v, float) for k, v in pts.items()}; S, E, Wr, H = (np.asarray(v, float) for v in joints["L"][:4])
    x = np.array([1., 0, 0]); u = lambda v: v / np.linalg.norm(v); flat = lambda v: v * [0, 1, 1]; d = lambda a: float(np.degrees(np.arccos(np.clip(a, -1, 1))))
    up = u(flat(p["neck"] - p["low"])); front = np.cross(x, up); sh = flat(p["neck"]) - up * .107 + front * -.008 * np.sign(front @ (p["neck"] - p["head"]) + 1e-9)   # the trunk at shoulder height
    v1 = u(flat(p["hip"]) - sh); f1 = np.cross(x, -v1)
    def straight(k):   # + = the hip is bent, - = bent back
        v2 = u(flat(p["knee" + k] - p["hip" + k])); return float(np.degrees(np.arctan2(v2 @ f1, v2 @ v1)))
    ln = flat(p["knee"]) - sh; sk = flat(p["knee"] - p["ankle"]); trunk = on("spine", "breast", "root", "pelvis", "clavicle", "shoulder"); head = on("head", "neck01", "neck02", "neck03", "jaw", "eye", "tongue", "oris", "risorius", "levator", "orbic", "tempor", "special"); scalp = head & (rest[:, 2] > 1.66)
    foot = on("foot", "toe") & left; heel = foot & (rest[:, 1] > .0); ball = foot & (rest[:, 1] < -.10); hips = trunk & (rest[:, 2] < 1.06); back = trunk & (rest[:, 2] > 1.36) & (rest[:, 1] > .05); leg = on("upperleg", "lowerleg"); arm = on("upperarm", "lowerarm") & left; hand = on("wrist", "metacarpal", "finger") & left
    N = normals(P, F); z = P[:, 2]; r = {"hip_open": straight(""), "rise": float(np.degrees(np.arctan2(ln[2], -ln[1]))), "shin": float(np.degrees(np.arctan2(-sk[1], sk[2]))), "knee_bend": d(u(p["knee"] - p["hip"]) @ u(p["ankle"] - p["knee"])), "hip_z": float(p["hip"][2]), "hips_low": float(z[hips].min()), "trunk_low": float(z[trunk].min()), "back_low": float(z[back].min()),
        "heel": float(z[heel].min()), "ball": float(z[ball].min()), "foot_at": [float(v) for v in P[foot].mean(0)], "back_at": [float(v) for v in P[back & (rest[:, 2] > 1.42)].mean(0)], "head_low": float(z[scalp].min()), "head_at": [float(v) for v in P[scalp].mean(0)], "face_up": float(np.degrees(np.arctan2(*(u(flat(p["head"] - p["neck"])) @ np.array([front, up]).T)))), "arm_low": float(z[arm | hand].min()), "knee_in": float(p["knee"][0] - p["ankle"][0]), "bend_p": d(u(E - S) @ u(Wr - E))}
    r.update({k: small_gap(P, N, *v) for k, v in sets["L"].items()}); lower = P[(leg | hips) & left]; A = P[hand]; r["hand_body"] = min(float(np.linalg.norm(lower[:, None] - A[i:i + 200][None], axis=2).min()) for i in range(0, len(A), 200))
    if Q.get("one"):
        fR = on("foot", "toe") & (rest[:, 0] < 0); r.update(free_open=straight("_R"), free_knee=d(u(p["knee_R"] - p["hip_R"]) @ u(p["ankle_R"] - p["knee_R"])), free_low=float(z[fR | (leg & (rest[:, 0] < 0) & (rest[:, 2] < .7))].min()))
    if not Q.get("load"):   # flat hands on the floor (or resting on the bench)
        fl = P[hand]; r.update(hand_at=[float(v) for v in fl.mean(0)], flat_far=float(max(z[on(q) & left].min() for q in ("metacarpal", "finger1", "finger2", "finger3", "finger4", "finger5"))), flat_in=-float(z[hand].min()), hand_out=float(H[0] - S[0]), wrist_b=d(u(Wr - E) @ u(P[on("finger3-1") & left].mean(0) - Wr)))
    if Q.get("hips"):   # empty hands on the belly: each finger near the skin (the shorts lie between), none in it, one place on the pelvis
        near = np.asarray(F); near = near[((trunk | leg) & (rest[:, 2] > .7) & (rest[:, 2] < 1.4))[near].all(1)]; w = P[hand].mean(0) - p["hip"]
        r.update(hip_far=max(small_gap(P, N, np.where(on(q) & left)[0], near) for q in ("metacarpal", "finger1", "finger2", "finger3", "finger4", "finger5")), hip_in=small_gap(P, N, np.where(hand)[0], near), hip_place=[float(w[0]), float(w @ front), float(w @ up)])
    if Q.get("bench"):
        M, s = next((np.asarray(M, float), s) for _, role, M, s in things if role == "seat"); g = box(P, M, s); e = np.array([M[1, 3] - s[1] / 2, M[2, 3] + s[2] / 2]); m = np.where(trunk & (rest[:, 1] > .02) & (np.abs(rest[:, 0]) < .12))[0]; k = m[np.argsort(np.hypot(P[m, 1] - e[0], P[m, 2] - e[1]))[:12]]
        r.update(edge=float(rest[k, 2].mean()), bench_in=float(g[trunk].min()), head_bench=float(g[head].min()), arm_bench=float(g[arm | hand].min()), leg_bench=float(g[leg].min()))
        r["legs_of_bench"] = min(float(box(P, np.asarray(M_, float), s_)[trunk | leg | arm].min()) for _, role, M_, s_ in things if role != "seat")
    if bar is not None:
        c = np.asarray(c, float); body = trunk | leg; dist = np.hypot(P[:, 1] - c[1], P[:, 2] - c[2]); near = body & (np.abs(P[:, 0]) < bar.get("pad", (0, .19))[1]); w = flat(c) - flat(p["hip"])
        r.update(pad_gap=float(dist[near].min()) - bar["pad"][0], bar_hip=float(np.linalg.norm(w)), bar_up=float(w @ up), bar_low=float(c[2] - max(bar.get("plates", (0,)))), pad_hand=float(P[hand, 0].min()) - bar["pad"][1])
        if Q["load"] == "db":   # one dumbbell across the hips, a closed hand round each head (27 Dec 2026; before: a flat hand on each end)
            M = np.eye(4); M[:3, 3] = c; hold = weight(P[hand], M, ((0., bar["inner"], .016), (bar["inner"], *bar["pad"][::-1]))); r["pad_hand"] = float(hold.min())
            near = np.asarray(F); near = near[(body & (rest[:, 2] > .55) & (rest[:, 2] < 1.4))[near].all(1)]
            r.update(hip_in=small_gap(P, N, np.where(hand)[0], near), end_far=max(float(hold[on(q)[hand]].min()) for q in ("metacarpal", "finger1", "finger2", "finger3", "finger4", "finger5")), wrist_b=d(u(Wr - E) @ u(P[on("finger3-1") & left].mean(0) - Wr)))
    return r


def thrust_checks(rows, start, end, jump, up, down, move):
    """start = hips low, end = hips high; up / down = seconds of lift and lowering"""
    Q = THRUSTS[move]; mx = lambda k: max(r[k] for r in rows if k in r); mn = lambda k: min(r[k] for r in rows if k in r); two = lambda k: (round(mn(k), 4), round(mx(k), 4)); s, e = rows[start], rows[end]; inn = lambda k, a, b: (two(k), a <= mn(k) and mx(k) <= b); at = lambda r, k, a, b: (r[k], a <= r[k] <= b)
    move_ = lambda k: max(float(np.linalg.norm(np.array(r[k]) - rows[0][k])) for r in rows); bench = Q.get("bench")
    C = [("feet do not move (m)", move_("foot_at"), move_("foot_at") < .001), ("heel on the floor, least / most (m)", *inn("heel", -.004, .003)), ("ball of the foot on the floor, least / most (m)", *inn("ball", -.004, .003)), ("top: shins upright, knee toward the toes = + (deg)", *at(e, "shin", -10, 10)), ("top: knee bend (deg)", *at(e, "knee_bend", *Q["knee"])),
         ("top: shoulder, hip and knee in one line, bent = + (deg)", *at(e, "hip_open", -5, 8)), ("hip never bent far back (deg)", mn("hip_open"), mn("hip_open") > -8), ("top: line shoulder - knee over level (deg)", *at(e, "rise", *Q["rise"])), ("knees over the feet, sideways (m)", *inn("knee_in", -.05, .05)), ("bottom: hips just over the floor (m)", *at(s, "hips_low", *Q["low"])), ("hips travel up (m)", e["hip_z"] - s["hip_z"], e["hip_z"] - s["hip_z"] > .18), ("trunk not in the floor, lowest (m)", mn("trunk_low"), mn("trunk_low") > -.004),
         ("arm not in the trunk, deepest (m)", mn("arm_trunk"), mn("arm_trunk") > -.012), ("forearm not in the upper arm, deepest (m)", mn("fore_upper"), mn("fore_upper") > (-.03 if Q.get("load") else -.012)), ("arms and hands not in the floor, lowest (m)", mn("arm_low"), mn("arm_low") > -.004),
         ("goes up (s)", up, .8 <= up <= 1.3), ("comes down (s)", down, 1.3 <= down <= 1.9), ("no pop, biggest change of step (m)", jump, jump < .004)]
    if bench:
        C += [("bench edge just under the shoulder blades, place on the back (height of the standing body, m)", *inn("edge", 1.22, 1.35)), ("upper back does not slide on the bench (m)", mx("edge") - mn("edge"), mx("edge") - mn("edge") < .02), ("back on the bench, deepest least / most (m)", *inn("bench_in", -.010, .002)), ("head free of the bench (m)", mn("head_bench"), mn("head_bench") > .01), ("arms free of the bench (m)", mn("arm_bench"), mn("arm_bench") > (.002 if Q.get("load") else -.004)),
              ("legs free of the bench (m)", mn("leg_bench"), mn("leg_bench") > .03), ("body free of the bench's frame (m)", mn("legs_of_bench"), mn("legs_of_bench") > .015), ("chin a little to the chest, neck forward, least / most (deg)", *inn("face_up", -5, 65))]
    else:
        C += [("upper back on the floor, least / most (m)", *inn("back_low", -.004, .003)), ("shoulders stay on their place (m)", move_("back_at"), move_("back_at") < .03), ("head on the floor, skin (hair under it), least / most (m)", *inn("head_low", .000, .012)), ("head still (m)", move_("head_at"), move_("head_at") < .015)]
    if Q.get("load") == "db":
        C += [("dumbbell on the hips: gap to the skin (shorts between), least / most (m)", *inn("pad_gap", -.006, .022)), ("dumbbell in the fold of the hips, along the trunk from the hip joint, least / most (m)", *inn("bar_up", -.03, .21)), ("palm, thumb and every finger on the head of the dumbbell, farthest (m)", mx("end_far"), mx("end_far") < .002), ("hand in the dumbbell, deepest (m)", -mn("pad_hand"), -mn("pad_hand") < .003), ("hand not in the belly or thigh, nearest to the skin (m)", mn("hip_in"), mn("hip_in") > -.003), ("dumbbell over the floor (m)", mn("bar_low"), mn("bar_low") > .01), ("elbow bend (deg)", *inn("bend_p", 25, 130)), ("wrist bend (deg)", mx("wrist_b"), mx("wrist_b") < 60)]
    elif Q.get("load"):
        C += [("pad on the hips: gap to the skin (shorts between), least / most (m)", *inn("pad_gap", -PAD_SOFT, .022)), ("bar in the fold of the hips, along the trunk from the hip joint, least / most (m)", *inn("bar_up", -.03, .21)), ("pad to the hands (m)", mn("pad_hand"), mn("pad_hand") > .005), ("plates over the floor (m)", mn("bar_low"), mn("bar_low") > .01)]
        if "bar_trunk" in rows[0]:
            C += [("bar itself free of the skin (m)", min(mn("bar_trunk"), mn("bar_leg")), min(mn("bar_trunk"), mn("bar_leg")) > .010), ("bar free of the arms (m)", mn("bar_arm"), mn("bar_arm") > .004), ("plates free of the body (m)", mn("plate_body"), mn("plate_body") > .03)]
    elif not bench:
        C += [("hands do not move (m)", move_("hand_at"), move_("hand_at") < .001), ("palm and every finger on the floor, farthest (m)", mx("flat_far"), mx("flat_far") < .003), ("hand in the floor, deepest (m)", mx("flat_in"), mx("flat_in") < .003), ("hands beside the body, out from the shoulder joint (m)", *inn("hand_out", -.02, .20)), ("hands free of the hips and legs (m)", mn("hand_body"), mn("hand_body") > .01), ("elbow bend (deg)", *inn("bend_p", 3, 40)), ("wrist bend (deg)", mx("wrist_b"), mx("wrist_b") < 60)]
    if Q.get("hips"):
        a = np.array([r["hip_place"] for r in rows]); a = float(np.linalg.norm(a - a[0], axis=1).max())
        C += [("palm and every finger on the belly, farthest from the skin (m)", mx("hip_far"), mx("hip_far") < .022), ("hand not in the belly or thigh, nearest to the skin (m)", mn("hip_in"), mn("hip_in") > -.003), ("hands stay at one place on the belly (m)", a, a < .008), ("elbow bend (deg)", *inn("bend_p", 40, 130)), ("wrist bend (deg)", mx("wrist_b"), mx("wrist_b") < 60)]
    if Q.get("one"):
        C += [("free leg straight, knee bend (deg)", *inn("free_knee", 0, 12)), ("top: free leg in line with the trunk, bent = + (deg)", *at(e, "free_open", -5, 10)), ("free leg off the floor (m)", mn("free_low"), mn("free_low") > .02)]
    for k, n, a, b in (("cloth_low", "shorts not in the floor, lowest (m)", -.004, 9.), ("cloth_bench", "shorts free of the bench (m)", .003, 9.), ("shoe", "sole of the standing shoe on the floor, least / most (m)", -.006, .006), ("hair", "hair on the floor or over the bench, least / most (m)", -.012, 9.)):
        if any(k in r for r in rows): C.append((n, *inn(k, a, b)))
    return C


def solid_points(shape, M, size):
    """points all over a box or a cylinder (radius, length along its Y), about 2 cm apart"""
    if shape == "box":
        h = np.asarray(size, float)[:3] / 2; ax = [np.linspace(-v, v, max(2, int(2 * v / .02) + 1)) for v in h]; o = []
        for i in range(3):
            j, k = [q for q in range(3) if q != i]; u, v = (q.ravel() for q in np.meshgrid(ax[j], ax[k]))
            for s in (-1, 1):
                p = np.zeros((len(u), 3)); p[:, i] = s * h[i]; p[:, j] = u; p[:, k] = v; o.append(p)
        q = np.concatenate(o)
    else:
        a = np.radians(np.arange(0, 360, 12)); y = np.linspace(-size[1] / 2, size[1] / 2, max(2, int(size[1] / .02) + 1)); o = [np.column_stack([size[0] * np.cos(a), np.full(len(a), v), size[0] * np.sin(a)]) for v in y]
        o += [np.column_stack([k * np.cos(a), np.full(len(a), v), k * np.sin(a)]) for v in (y[0], y[-1]) for k in np.arange(0, size[0], .02)]; q = np.concatenate(o)
    return q @ M[:3, :3].T + M[:3, 3]


def turned(rot):
    """XYZ angles in degrees -> matrix, as Blender's Euler"""
    a, b, c = np.radians(rot); x, y, z = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]]), np.array([[np.cos(b), 0, np.sin(b)], [0, 1, 0], [-np.sin(b), 0, np.cos(b)]]), np.array([[np.cos(c), -np.sin(c), 0], [np.sin(c), np.cos(c), 0], [0, 0, 1]])
    return z @ y @ x


def legs_frame(P, F, part, fingers, foot, ankle, rot, sets, joints, bar, c, things, spine, leg, fold):
    """One frame. things = [(name, role, shape, matrix, size)] of the WHOLE machine as it stands on this frame; roles: "back", "seat", "head" = pads,
    "foot" = foot plate, "shin" = roller, "pivot" = the machine's turning point, "rail", "slide", "load" (moving), "" = frame. rot = the left foot's angles
    in the recipe on this frame, fold = folds(), spine = (low, neck), leg = (hip, knee) of the left side."""
    r = curl_frame(P, F, part, {}, np.arange(len(P)), P.mean(0), 0, sets, joints, weights={}); [r.pop(k) for k in ("heel", "ball")]
    low, neck, hip, knee, ankle = (np.asarray(v, float) for v in (*spine, *leg, ankle)); d = neck - low; n = np.linalg.norm(d); d = d / n; r["lean"] = float(np.degrees(np.arctan2(-d[1], d[2])))
    c = np.asarray(c, float); q = handle_gap(P, c, bar); g = handle_gap(P, c, bar, True)
    for k in ("trunk", "head", "arm", "leg"):
        r["bar_" + k] = float(q[part[k]].min())
    f = {k: float(g[i].min()) for k, i in fingers.items()}
    r["finger_gap"] = max(f.values()); r["loose"] = max(f, key=f.get); r["finger_in"] = -min(float(g[part["hand"]].min()), min(f.values()))
    r["hand_frame"] = float(handle_gap(P[part["hand"]], c, bar, False).min()); N = normals(P, F); r["arm_leg"] = arm_leg(P, F, part["arm"] | part["hand"], part["leg"])
    r["hand_trunk"] = min(small_gap(P, N, np.where(part["hand"] & ((1 if s == "L" else -1) * P[:, 0] > 0))[0][::3], v["arm_trunk"][1]) for s, v in sets.items())
    u, v = knee - hip, ankle - knee; r["knee_bend"] = float(np.degrees(np.arccos(np.clip(u @ v / np.linalg.norm(u) / np.linalg.norm(v), -1, 1))))
    r["hip"], r["knee"], r["ankle"] = ([round(float(x), 5) for x in p] for p in (hip, knee, ankle)); r["thigh_up"] = float(np.degrees(np.arctan2(u[2], -u[1])))
    r["feet_apart"] = float(ankle[0] - joints["L"][0][0]); r.update({k: self_gap(P, N, *v) for k, v in fold.items()})
    Q = turned(rot); w = knee - ankle; r["shin_off"] = float(np.degrees(np.arccos(np.clip(w @ Q[:, 2] / np.linalg.norm(w), -1, 1)))); r["knee_out"] = float(np.degrees(np.arctan2(w @ Q[:, 0], w @ -Q[:, 1])))
    along = (P - low) @ d / n; body = part["trunk"] | part["head"] | part["arm"] | part["leg"] | part["hand"]; seated = part["trunk"] | part["leg"]; limbs = part["arm"] | part["hand"]; r["foot_low"] = float(P[foot][:, 2].min())
    spot = {"hips": seated & (along < .25) & (along > -.3), "back": part["trunk"] & (along > .5)}; fn = {"box": box, "cyl": cyl}; far = (9., ""); r["arm_pad"] = 9.
    for nm, role, shape, M, s in things:
        q = fn[shape](P, M, s)
        if role == "back": r.update({"pad_" + k: float(q[m].min()) for k, m in spot.items()})
        elif role == "seat": r["seat"] = float(q[seated].min()); r["seat_thigh"] = float(q[part["leg"] & (along < 0)].min()); h = np.asarray(s, float) / 2; r["seat_knee"] = float(M[1, 3] - np.abs(M[1, :3]) @ h - knee[1])
        elif role == "head": r["pad_head"] = float(q[part["head"]].min())
        elif role == "foot":   # which way the sole points: the plate's own -Y
            y = (P[foot] - ankle) @ -M[:3, 1]; r["heel"], r["ball"] = float(q[foot][y < 0].min()), float(q[foot][y > .08].min()); t = Q @ [0, -1, 0]; r["toe_out"] = float(np.degrees(np.arctan2(t @ M[:3, 0], t @ -M[:3, 1])))
            r["plate_rim"] = float(min((np.asarray(s)[i] / 2 - np.abs((P[foot] - M[:3, 3]) @ M[:3, i])).min() for i in (0, 1)))
        elif role == "shin": r["shin_pad"] = float(q[part["leg"]].min()); r["foot_pad"] = float(q[foot].min()); r["pad_up"] = float((M[:3, 3] - ankle) @ (knee - ankle) / np.linalg.norm(knee - ankle))
        elif role == "pivot": r["pivot"] = min(r.get("pivot", 9.), float(np.hypot(*(M[:3, 3] - knee)[1:])))
        if role in ("back", "seat", "head"): r["arm_pad"] = min(r["arm_pad"], float(q[limbs].min()))
        elif role not in ("foot", "shin"): far = min(far, (float(q[body].min()), nm))
    r["frame_body"], r["frame_part"] = far; near = (9., "")
    for nm, role, shape, M, s in things:
        if role not in MOVING: continue
        p = solid_points(shape, M, s); near = min(near, (float(handle_gap(p, c, bar).min()), nm + " / handles"), (float(p[:, 2].min()), nm + " / floor"))
        for n2, r2, sh2, M2, s2 in things:
            if r2 in MOVING or (role, r2) in (("slide", "rail"), ("load", "pivot")): continue
            near = min(near, (float(fn[sh2](p, M2, s2).min()), nm + " / " + n2))
    r["machine_gap"], r["machine_part"] = near
    return r


def legs_checks(rows, start, end, jump, up, down, move):
    """up, down = seconds of the way to "end" and back to "start" (a press lowers toward "end", an extension lifts)"""
    mx = lambda k: max(r[k] for r in rows); mn = lambda k: min(r[k] for r in rows); two = lambda k: (round(mn(k), 4), round(mx(k), 4)); A, Z = rows[start], rows[end]; on = lambda k, a, b: a < mn(k) and mx(k) < b
    stay = lambda k: max(float(np.linalg.norm(np.subtract(r[k], A[k]))) for r in rows); s = [x for x in "LR" if "bend_" + x in A]; press = move in PRESSES; K0, K1 = (PRESSES if press else EXTENSIONS)[move][:2]
    lo, hi = min(mn("bend_" + x) for x in s), max(mx("bend_" + x) for x in s)
    C = [("handles to the head and trunk, nearest (m)", min(mn("bar_head"), mn("bar_trunk")), min(mn("bar_head"), mn("bar_trunk")) > .01), ("handles to the legs, skin, nearest (m)", mn("bar_leg"), mn("bar_leg") > .02), ("handles to the arms, nearest (m)", mn("bar_arm"), mn("bar_arm") > .005),
         ("rest of the handle to the hands, nearest (m)", mn("hand_frame"), mn("hand_frame") > .001), ("arms and hands to the legs, nearest (m)", mn("arm_leg"), mn("arm_leg") > .004), ("hands to the trunk, nearest (m)", mn("hand_trunk"), mn("hand_trunk") > .004),
         ("arms and hands to the pads, nearest (m)", mn("arm_pad"), mn("arm_pad") > .003), ("arms relaxed and still, elbow bend least / most (deg)", (round(lo, 1), round(hi, 1)), 10 < lo and hi < 75 and hi - lo < .5),
         ("frame and moving parts to the body, nearest (m)", mn("frame_body"), mn("frame_body") > .015), ("moving parts of the machine to its fixed parts, the handles and the floor, nearest (m)", mn("machine_gap"), mn("machine_gap") > .004),
         ("hips to the back pad, skin, least / most (m); the shorts stand off at least 0.0065, so they press into the pad", two("pad_hips"), on("pad_hips", -.008, .006)), ("upper back to the back pad, least / most (m)", two("pad_back"), on("pad_back", -.008, .002)), ("hips and thighs to the seat, least / most (m)", two("seat"), on("seat", -.008, .002)),
         ("skin of the head to its pad (hair between), least / most (m)", two("pad_head"), on("pad_head", .002, .012)), ("trunk held still, lean changes (deg)", mx("lean") - mn("lean"), mx("lean") - mn("lean") < .3), ("hip joint stays in its place (m)", stay("hip"), stay("hip") < .002),
         ("knee bend at the start (deg)", A["knee_bend"], K0[0] < A["knee_bend"] < K0[1]), ("knee bend at the end (deg)", Z["knee_bend"], K1[0] < Z["knee_bend"] < K1[1]), ("knee never straighter than that, least bend (deg)", mn("knee_bend"), mn("knee_bend") > min(K0[0], K1[0]))]
    if press:
        a, z = np.array(A["ankle"]), np.array(Z["ankle"]); w = a - z; way = float(np.linalg.norm(w)); w = w / way; off = max(float(np.linalg.norm(np.cross(np.array(r["ankle"]) - z, w))) for r in rows); deg = float(np.degrees(np.arctan2(w[2], np.hypot(*w[:2])))); bent = [r for r in rows if r["knee_bend"] > 30]
        out = max(abs(r["knee_out"]) for r in bent)
        C += [("heel to the foot plate, least / most (m)", two("heel"), on("heel", -.004, .002)), ("ball of the foot to the foot plate, least / most (m)", two("ball"), on("ball", -.004, .002)), ("whole foot on the plate, to its rim (m)", mn("plate_rim"), mn("plate_rim") > .01),
              ("plate off its straight line (m)", off, off < .002), ("way of the plate against level (deg)", deg, 44 < deg < 46), ("way of the plate (m)", way, way > .25), ("feet shoulder-wide, ankle outside the shoulder joint (m)", A["feet_apart"], abs(A["feet_apart"]) < .04), ("toes a little out (deg)", A["toe_out"], 5 < A["toe_out"] < 30),
              ("knees off the toe line while bent, worst (deg)", out, out < 8), ("ankle bends, shin off square to the sole at most (deg)", mx("shin_off"), mx("shin_off") < 35), ("calf and thigh pressed together, deepest (m)", mn("calf_thigh"), mn("calf_thigh") > -.050),
              ("belly and thigh pressed together, deepest (m)", mn("belly_thigh"), mn("belly_thigh") > -PRESSES[move][2]), ("lowering is slower than the press (s)", (up, down), up > down * 1.2)]
    else:
        C += [("round pad on the shins, least / most (m)", two("shin_pad"), on("shin_pad", -.006, .002)), ("round pad just above the feet: its middle over the ankle joint (m)", two("pad_up"), on("pad_up", .05, .13)), ("round pad to the feet, nearest (m)", mn("foot_pad"), mn("foot_pad") > 0),
              ("knee joint to the machine's turning point (m)", mx("pivot"), mx("pivot") < .010), ("thighs still: the knee joint moves (m)", stay("knee"), stay("knee") < .003), ("thighs flat on the seat (m)", two("seat_thigh"), on("seat_thigh", -.008, .002)),
              ("thighs off level (deg)", mx("thigh_up"), abs(mx("thigh_up")) < 10), ("back of the knee at the edge of the seat: edge to the knee joint (m)", mn("seat_knee"), .03 < mn("seat_knee") < .10), ("feet over the floor, lowest (m)", mn("foot_low"), mn("foot_low") > .04), ("lowering is slower than the lift (s)", (up, down), down > up * 1.2)]
    return C + [("arm pressed into the trunk, deepest (m)", mn("arm_trunk"), mn("arm_trunk") > -.012), ("forearm pressed into the upper arm, deepest (m)", mn("fore_upper"), mn("fore_upper") > -.030), ("no jump: a skin point's step changes from frame to frame at most (m)", jump, jump < .012)]


# ---- presses and flies on a bench, flat or inclined, with a bar or two dumbbells (25 Dec 2026); numbers from curl_frame plus the trunk's own frame ----

# bench = angle of the back pad (deg); feet = place of the hand at the bottom, from the shoulder joint toward the feet along the trunk (m);
# side = upper arm against the trunk at the bottom (deg); fore = forearm off upright at the bottom and on any frame, at most (deg), None = a fly; palms = which way the handles lie
# ("across" the body = palms to the feet, "trunk" = along the trunk, "level" = level and straight forward, palms face each other); without it: a press across, a fly trunk
BENCHES = {"press_flat": dict(bench=0, feet=(.03, .17), side=(55, 78), fore=(10, 22)), "press_incline": dict(bench=30, feet=(-.05, .09), side=(35, 80), fore=(12, 24)),
           "fly_flat": dict(bench=0, feet=(-.02, .16), side=(65, 100), fore=None), "fly_incline": dict(bench=30, feet=(-.08, .12), side=(60, 105), fore=None, palms="level"),
           "press_floor": dict(bench=0, feet=(.02, .24), side=(40, 78), fore=(10, 22), above=(.02, .17), floor=True),   # flat on the floor: the upper arms stop on it (27 Dec 2026)
           "press_neutral": dict(bench=0, feet=(.10, .24), side=(15, 55), fore=(10, 22), palms="trunk"),
           # presses overhead on a bench (26 Dec 2026), judged by over_checks: the pose "start" is the bottom, "end" = arms up
           "over_db": dict(bench=80, over=True), "over_bar": dict(bench=80, over=True), "over_turn": dict(bench=80, over=True, turn=True),
           # presses on a bench that falls toward the head (26 Dec 2026): the legs are held by two rolls, the feet are off the floor
           "press_decline": dict(bench=-15, feet=(.06, .20), side=(45, 78), fore=(12, 24), rolls=True),
           # only the elbow moves (26 Dec 2026, triceps), judged by ext_checks: "start" = arms up, "end" = elbows bent. lean = upper arm off upright toward the head (deg),
           # crown = hand past the top of the head along the trunk, face = hand over the highest skin of the head, square to the trunk (m, both at "end"), head = nearest to the head, at the bottom at most (m)
           "ext_bar": dict(bench=0, ext=True, lean=(-5, 20), crown=(-.14, .04), face=(.02, .12), head=.09), "ext_db": dict(bench=0, ext=True, lean=(-5, 20), crown=(-.16, .06), face=(-.14, .08), head=.12),
           "ext_bar_incline": dict(bench=30, ext=True, lean=(-5, 25), crown=(-.03, .16), face=(-.25, .08), head=.12), "ext_db_incline": dict(bench=30, ext=True, lean=(-5, 25), crown=(-.03, .16), face=(-.25, .08), head=.12),
           # 27 Dec 2026, limits set before measuring. squeeze = two dumbbells pressed together: they touch on every frame, so they stay so high over the chest that the plates miss it (above).
           # out = elbow out from the shoulder joint, wide = hand inside the elbow at most: hands on the inner bends of a bent bar stand closer than the elbows
           "press_neutral_incline": dict(bench=30, feet=(.02, .17), side=(15, 58), fore=(12, 24), palms="level"), "press_squeeze": dict(bench=0, feet=(.04, .22), side=(15, 60), fore=(40, 40), palms="trunk", squeeze=True, above=(.07, .13)),
           "fly_decline": dict(bench=-15, feet=(-.02, .18), side=(60, 100), fore=None, palms="level", rolls=True), "ext_db_decline": dict(bench=-15, ext=True, lean=(-5, 20), crown=(-.16, .06), face=(-.14, .08), head=.12, rolls=True),
           "ext_ez_decline": dict(bench=-15, ext=True, lean=(-5, 20), crown=(-.16, .06), face=(.02, .13), head=.09, out=(-.04, .06), wide=.08, rolls=True),
           "ext_cup_up": dict(bench=80, ext=True, upright=True, cup=True, bend=(95, 140), lean=(-5, 20), crown=(-.30, .06), face=(-.46, -.12), head=.21, out=(-.10, .06), wide=.21),   # one dumbbell in both palms (27 Dec 2026): the hands meet in the middle, so the elbows come in a little as the arms get long
           "ext_cup": dict(bench=0, ext=True, gap=.02, cup=True, bend=(68, 135), lean=(-5, 60), crown=(-.10, .20), face=(-.30, .12), head=.16, out=(-.10, .06), wide=.21),   # the same on a flat bench
           "ext_cup_stand": dict(bench=90, ext=True, upright=True, cup=True, stand=True, bend=(95, 140), lean=(-14, 20), crown=(-.30, .06), face=(-.46, -.12), head=.21, out=(-.10, .06), wide=.21),   # the sitting one, on the feet: no bench, so no rule about a pad
           "pull_bar": dict(bench=0, ext=True, pull=True, gap=.03, bend=(15, 40), lean=(-5, 100), crown=(.10, .50), face=(-.40, .05), head=.30), "ext_bar_behind": dict(bench=0, ext=True, pull=True, gap=.03, bend=(80, 130), lean=(-5, 50), crown=(-.02, .24), face=(-.26, .10), head=.16),   # with a bar (27 Dec 2026)
           "pull_cup": dict(bench=0, ext=True, pull=True, gap=.02, cup=True, bend=(15, 40), lean=(-5, 100), crown=(.10, .45), face=(-.40, .05), head=.16, out=(-.12, .06), wide=.21),   # pullover: the arms stay almost straight, the shoulder does the work
           "ext_db_up": dict(bench=80, ext=True, upright=True, bend=(100, 140), lean=(-14, 20), crown=(-.24, .06), face=(-.46, -.18), head=.21),   # the same with a dumbbell in one hand
           "ext_bar_up": dict(bench=80, ext=True, upright=True, bend=(100, 140), lean=(-5, 20), crown=(-.24, .06), face=(-.46, -.18), head=.21),   # sitting upright, the bar goes down behind the head (27 Dec 2026)
           "ext_jm": dict(bench=0, ext=True, pull=True, gap=.03, bend=(120, 150), lean=(-90, 5), crown=(-.40, -.05), face=(.02, .30), head=.30),   # JM press: the elbows come down and forward, the bar over the upper chest (27 Dec 2026)
           "ext_ez": dict(bench=0, ext=True, lean=(-5, 20), crown=(-.14, .04), face=(.02, .12), head=.09, out=(-.04, .06), wide=.08)}


def bench_frame(P, F, part, fingers, foot, ankle, toe, sets, joints, spine, things, bar=None, c=None, weights=None):
    """One frame. things = [(name, role, matrix, size)] = the boxes of the bench and rack; role "pad" = the back pad, "seat" = the seat of an inclined bench.
    part also has "hips" and "back" = the skin that lies on the back pad. The rest as curl_frame. Trunk frame: toward the feet, over the chest, out to the side."""
    r = curl_frame(P, F, part, fingers, foot, ankle, toe, sets, joints, bar=bar, c=c, weights=weights)
    low, neck = (np.asarray(v, float) for v in spine); z = neck - low; z[0] = 0; z = z / np.linalg.norm(z); n = np.array([0, -z[2], z[1]]); r["lean"] = float(np.degrees(np.arctan2(z[2], z[1]))); r["frame_body"] = r["weight_bench"] = 9.
    if bar: r["bar_mid"] = float(abs(c[0]))
    q, rr = bar_points(c, bar) if bar else (np.concatenate([weight_points(np.asarray(M, float)) for M in weights.values()]), 0.)
    for nm, role, M, s in things:
        fn = box if len(s) == 3 else cyl; d = fn(P, M, s); g = float((fn(q, M, s) - rr).min())   # a roll = (radius, length)
        if g < r["weight_bench"] and not nm.startswith("smith "): r["weight_bench"], r["bench_part"] = g, nm
        if role == "pad":
            r.update({"pad_" + k: float(d[part[k]].min()) for k in ("hips", "back", "head")}); r["pad_arm"] = float(min(d[part["arm"]].min(), d[part["hand"]].min())); r["pad_deg"] = float(abs(np.degrees(np.arctan2(M[2, 1], M[1, 1]))))
        elif role == "seat": r["seat"] = float(d[part["trunk"] | part["leg"]].min()); r["seat_arm"] = float(min(d[part["arm"]].min(), d[part["hand"]].min()))
        elif role in ("knee roll", "ankle roll"): k = role[:-5]; r["roll_" + k] = float(d[part["leg"]].min()); r["roll_foot"] = min(r.get("roll_foot", 9.), float(d[foot].min())); r["foot_low"] = float(P[foot][:, 2].min())
        else: r["frame_body"] = min(r["frame_body"], float(min(d[part[k]].min() for k in ("trunk", "head", "hand", "arm", "leg"))))
    r["head_top"], r["head_face"] = float((P[part["head"]] @ z).max()), float((P[part["head"]] @ n).max())
    for s, v in joints.items():
        S, E, W, H = (np.asarray(x, float) for x in v); r["crown_" + s], r["face_" + s] = float(H @ z) - r["head_top"], float(H @ n) - r["head_face"]; a = (P - S) @ z; m = part["trunk"] & (a > -.16) & (a < 0) & (np.abs(P[:, 0]) < .20)
        r["feet_" + s] = float((S - H) @ z); r["over_" + s] = float((H - S) @ n - ((P[m] - S) @ n).max()); r["side_" + s] = float(np.degrees(np.arccos(np.clip((S - E) @ z / np.linalg.norm(E - S), -1, 1)))); r["reach_" + s] = float(np.linalg.norm(H - S)); r["el_low_" + s] = float((E - S) @ n)
        if weights and s in weights: x = np.asarray(weights[s], float)[:3, 0]; r["along_" + s], r["across_" + s] = (float(np.degrees(np.arccos(min(1, abs(x @ k))))) for k in (z, np.array([1., 0, 0]))); r["level_" + s] = float(np.degrees(np.arccos(min(1, abs(x[1]))))); r["turn_" + s] = float(np.degrees(np.arctan2(x[1], x[0] if s == "L" else -x[0]))) % 360; r["tip_" + s] = float(np.degrees(np.arcsin(min(1, abs(x[2])))))
    return r


def over_checks(rows, start, end, jump, up, down, move, bar=False, sides="LR"):
    """A press overhead done sitting against an upright pad (26 Dec 2026): the standing press's checks plus the bench. Limits set before measuring."""
    B = BENCHES[move]; mx = lambda k: max(r[k] for r in rows); mn = lambda k: min(r[k] for r in rows); two = lambda k: (round(mn(k), 4), round(mx(k), 4)); s = [x for x in sides if "bend_" + x in rows[0]]; w = "bar" if bar else "dumbbell"; on = lambda k, a, b: a < mn(k) and mx(k) < b
    C = shoulder_checks(rows, start, end, jump, up, down, "press", bar=bar, sides=sides)
    C += [("back pad against level (deg)", mx("pad_deg"), abs(mx("pad_deg") - B["bench"]) < 2), ("trunk lies along the pad (deg)", two("lean"), on("lean", B["bench"] - 6, B["bench"] + 6)), ("head to the back pad, nearest (m)", mn("pad_head"), mn("pad_head") > .002),
          ("arms to the back pad, nearest (m)", mn("pad_arm"), mn("pad_arm") > .005), ("hips and thighs to the seat, skin, least / most (m); the shorts stand off at least 0.0065", two("seat"), on("seat", -.008, .006)), ("arms to the seat, nearest (m)", mn("seat_arm"), mn("seat_arm") > .005),
          (w + " to the bench, nearest (m)", mn("weight_bench"), mn("weight_bench") > .02), ("frame of the bench to the body, nearest (m)", mn("frame_body"), mn("frame_body") > .010)]
    if bar: C.append(("bar stays in the middle of the body, off to one side at most (m)", mx("bar_mid"), mx("bar_mid") < .001))
    elif B.get("turn"):
        a, z = ([round(rows[f]["turn_" + x], 1) for x in s] for f in (start, end)); back = max(max(p["turn_" + x] - q["turn_" + x] for p, q in zip(rows[start:end], rows[start + 1:end + 1])) for x in s)
        C += [("palms to the body at the start (deg off)", a, max(min(v, 360 - v) for v in a) < 25), ("palms forward at the top (deg off)", [round(abs(180 - v), 1) for v in z], max(abs(180 - v) for v in z) < 25), ("palms turn one way only on the way up, back at most (deg)", back, back < .5),
              ("dumbbells stay level (deg)", max(mx("tip_" + x) for x in s), max(mx("tip_" + x) for x in s) < 12)]
    else: C.append(("palms forward, handle off straight across (deg)", max(mx("across_" + x) for x in s), max(mx("across_" + x) for x in s) < 12))
    return C


def roll_checks(rows):
    """a decline bench: two rolls hold the legs, the feet hang"""
    mx = lambda k: max(r[k] for r in rows); mn = lambda k: min(r[k] for r in rows); two = lambda k: (round(mn(k), 4), round(mx(k), 4)); on = lambda k, a, b: a < mn(k) and mx(k) < b
    return [("roll under the knees, skin, least / most (m)", two("roll_knee"), on("roll_knee", -.008, .002)), ("roll in front of the ankles, skin, least / most (m)", two("roll_ankle"), on("roll_ankle", -.006, .002)), ("rolls to the feet, nearest (m)", mn("roll_foot"), mn("roll_foot") > 0), ("feet over the floor, lowest (m)", mn("foot_low"), mn("foot_low") > .04)]


def ext_checks(rows, start, end, jump, down, up, move, bar=False, sides="LR", cloth=.022):
    """A triceps extension on a bench (26 Dec 2026): the upper arms stand still, only the elbows bend. Limits set before measuring, from coaching knowledge."""
    B = BENCHES[move]; mx = lambda k: max(r[k] for r in rows); mn = lambda k: min(r[k] for r in rows); two = lambda k: (round(mn(k), 4), round(mx(k), 4)); s = [x for x in sides if "bend_" + x in rows[0]]; w = "bar" if bar else "dumbbell"
    at = lambda k, f: [round(rows[f][k + x], 4) for x in s]; within = lambda v, a, b: all(a < x < b for x in v); span = lambda k: max(mx(k + x) - mn(k + x) for x in s); on = lambda k, a, b: a < mn(k) and mx(k) < b
    lean = [float(np.degrees(np.arctan2(-r["el_fwd_" + x], r["el_up_" + x]))) for r in rows for x in s]; still = max(span(k) for k in ("el_fwd_", "el_out_", "el_up_")); wide = [r["hand_out_" + x] - r["el_out_" + x] for r in rows for x in s]
    C = [("back pad against level (deg)", mx("pad_deg"), abs(mx("pad_deg") - abs(B["bench"])) < 2), ("trunk lies along the pad (deg)", two("lean"), on("lean", B["bench"] - 6, B["bench"] + 6)),
         ("ONLY THE ELBOW MOVES: elbow against the shoulder joint, moves at most (m)", still, B.get("pull") or still < (.09 if B.get("cup") else .010)), ("upper arm off upright, toward the head, least / most (deg)", (round(min(lean), 1), round(max(lean), 1)), B["lean"][0] < min(lean) and max(lean) < B["lean"][1]),
         ("elbows stay in, out from the shoulder joint, least / most (m)", (round(min(at("el_out_", end)), 4), round(max(mx("el_out_" + x) for x in s), 4)), all(B.get("out", (-.02, .06))[0] < mn("el_out_" + x) and mx("el_out_" + x) < B.get("out", (-.02, .06))[1] for x in s)), ("hand straight over the elbow seen from the feet, off to the side (m)", (round(min(wide), 4), round(max(wide), 4)), max(map(abs, wide)) < B.get("wide", .04)),
         ("hand stays on its arc round the elbow, distance changes (m)", span("radius_"), B.get("pull") or span("radius_") < (.06 if B.get("cup") else .008)), ("arms nearly straight at the top, elbow bend (deg)", at("bend_", start), within(at("bend_", start), 5, 20)), ("elbows well bent at the bottom (deg)", at("bend_", end), within(at("bend_", end), *B.get("bend", (90, 130)))),
         (w + " to the head, nearest on any frame (m)", mn("bar_head"), mn("bar_head") > B.get("gap", .035)), (w + " close to the head at the bottom (m)", rows[end]["bar_head"], rows[end]["bar_head"] < B["head"]),
         ("hand past the top of the head at the bottom, along the trunk (m)", at("crown_", end), within(at("crown_", end), *B["crown"])), ("hand over the face at the bottom, square to the trunk (m)", at("face_", end), within(at("face_", end), *B["face"])),
         (w + " to the trunk, nearest (m)", mn("bar_trunk"), mn("bar_trunk") > .05), (w + " to the thighs, skin, nearest (m)", mn("bar_leg"), mn("bar_leg") > cloth), (w + (" to the arms, nearest (m)" if bar else " plates to the arms, nearest (m)"), mn("bar_arm"), mn("bar_arm") > .002),
         ("plates to the body, nearest (m)" if bar else "plates to the fists, nearest (m)", mn("plate_body"), mn("plate_body") > (.05 if bar else -.002 if B.get("cup") else 0)), (w + " to the bench, nearest (m)", mn("weight_bench"), mn("weight_bench") > .02), ("frame of the bench to the body, nearest (m)", mn("frame_body"), mn("frame_body") > .010)]
    if B.get("cup"): pass
    elif bar: C.append(("bar stays in the middle of the body, off to one side at most (m)", mx("bar_mid"), mx("bar_mid") < .001))
    else:
        off = max(90 - mn("across_" + x) for x in s); C.append(("palms face each other, handle off the plane of the forearm's way (deg)", off, off < 12))
        if mn("two_weights") < 9: C.append(("dumbbell to dumbbell, nearest (m)", mn("two_weights"), mn("two_weights") > .01))
    if "seat" in rows[0]: C += [("hips and thighs to the seat, skin, least / most (m); the shorts stand off at least 0.0065", two("seat"), on("seat", -.008, .006)), ("arms to the seat, nearest (m)", mn("seat_arm"), mn("seat_arm") > .005)]
    return C + (roll_checks(rows) if B.get("rolls") else [("skin of the heel to the floor, least / most (m)", two("heel"), -.004 < mn("heel") and mx("heel") < .002), ("skin of the ball of the foot to the floor, least / most (m)", two("ball"), -.004 < mn("ball") and mx("ball") < .002)]) + [
                ("arm pressed into the trunk, deepest (m)", mn("arm_trunk"), mn("arm_trunk") > -.012), ("forearm pressed into the upper arm, deepest (m)", mn("fore_upper"), mn("fore_upper") > -.030),
                ("no jump: a skin point's step changes from frame to frame at most (m)", jump, jump < .012), ("lowering is slower than the lift (s)", (down, up), down > up * 1.2)]


# a Smith bar never leaves its two upright rails, so it cannot come back over the shoulders as a free bar does (27 Dec 2026): {part of a check's name: the highest value that is right here}
RAILS = {"rail_flat": ("press_flat", {"at the top, forward": .12}), "rail_incline": ("press_incline", {"at the top, forward": .12}), "rail_decline": ("press_decline", {"at the top, forward": .12, "forearm off upright at the bottom": 16}),
         "rail_over": ("over_bar", {"at the top, forward": .19, "further forward than at the start": .13})}
BENCHES.update({k: BENCHES[b] for k, (b, _) in RAILS.items()})


def rails(judge):
    def with_rails(rows, start, end, jump, down, up, move, **k):
        most = RAILS.get(move, (0, {}))[1]; got = judge(rows, start, end, jump, down, up, move, **k)
        if BENCHES[move].get("stand"): got = [c for c in got if " pad" not in c[0] and " bench" not in c[0]]
        return [(n, v, ok or any(t in n and -.02 < (min(v) if isinstance(v, (list, tuple)) else v) and (max(v) if isinstance(v, (list, tuple)) else v) < m for t, m in most.items())) for n, v, ok in got]
    return with_rails


@rails
def bench_checks(rows, start, end, jump, down, up, move, bar=False, sides="LR", cloth=.022):
    """start = arms up, end = the bottom; down, up = seconds of the way there and back. A press overhead: the other way round, see over_checks"""
    if BENCHES[move].get("over"):
        return over_checks(rows, start, end, jump, down, up, move, bar=bar, sides=sides)
    if BENCHES[move].get("ext"):
        return ext_checks(rows, start, end, jump, down, up, move, bar=bar, sides=sides, cloth=cloth)
    B = BENCHES[move]; mx = lambda k: max(r[k] for r in rows); mn = lambda k: min(r[k] for r in rows); two = lambda k: (round(mn(k), 4), round(mx(k), 4)); s = [x for x in sides if "bend_" + x in rows[0]]; w = "bar" if bar else "dumbbell"
    at = lambda k, f: [round(rows[f][k + x], 4) for x in s]; within = lambda v, a, b: all(a < x < b for x in v); span = lambda k: max(mx(k + x) - mn(k + x) for x in s); most = lambda k: max(mx(k + x) for x in s); on = lambda k, a, b: a < mn(k) and mx(k) < b
    C = [("back pad against level (deg)", mx("pad_deg"), abs(mx("pad_deg") - abs(B["bench"])) < 2), ("trunk lies along the pad (deg)", two("lean"), on("lean", B["bench"] - 6, B["bench"] + 6)),
         (w + " to the thighs, skin, nearest (m); the shorts stand off up to 0.02", mn("bar_leg"), mn("bar_leg") > cloth), (w + " to the head, nearest (m)", mn("bar_head"), mn("bar_head") > .05),
         (w + (" to the arms, nearest (m)" if bar else " plates to the arms, nearest (m)"), mn("bar_arm"), mn("bar_arm") > .002), ("plates to the body, nearest (m)" if bar else "plates to the fists, nearest (m)", mn("plate_body"), mn("plate_body") > (.05 if bar else 0)),
         (w + " to the bench, nearest (m)", mn("weight_bench"), mn("weight_bench") > .02), ("frame of the bench to the body, nearest (m)", mn("frame_body"), mn("frame_body") > .010),
         ("arms nearly straight at the top, elbow bend (deg)", at("bend_", start), within(at("bend_", start), 5, 25)), ("weight over the shoulder joints at the top, forward (m)", at("hand_fwd_", start), within(at("hand_fwd_", start), -.05, .05)),
         ("hand at the bottom, from the shoulder joint toward the feet (m)", at("feet_", end), within(at("feet_", end), *B["feet"])), ("upper arm from the body at the bottom (deg)", at("side_", end), within(at("side_", end), *B["side"]))]
    if bar: C += [("bar stays in the middle of the body, off to one side at most (m)", mx("bar_mid"), mx("bar_mid") < .001), ("bar touches the chest at the bottom (m)", rows[end]["bar_trunk"], -.006 < rows[end]["bar_trunk"] < .002), ("bar to the trunk, nearest on any frame (m)", mn("bar_trunk"), mn("bar_trunk") > -.006)]
    else:
        C += [("dumbbell to the trunk, nearest (m)", mn("bar_trunk"), mn("bar_trunk") > .003), ("handle against the chest skin at the bottom, over it (m)", at("over_", end), within(at("over_", end), *B.get("above", (-.05, .05))))]
        if B.get("squeeze"):
            wide = max(2 * abs(mx("hand_out_" + x) - mn("hand_out_" + x)) for x in s); C += [("DUMBBELLS PRESSED TOGETHER: gap between them, least / most on every frame (m)", two("two_weights"), on("two_weights", -.0015, .0025)), ("hands do not go apart or together (m)", wide, wide < .003)]
        elif mn("two_weights") < 9: C.append(("dumbbell to dumbbell, nearest (m)", mn("two_weights"), mn("two_weights") > .01))
        k, t = {"across": ("across_", "palms toward the feet, handle off straight across (deg)"), "trunk": ("along_", "palms face each other, handle off the trunk's line (deg)"), "level": ("level_", "palms face each other, handle off level and straight forward (deg)")}[B.get("palms", "across" if B["fore"] else "trunk")]; C.append((t, most(k), most(k) < 12))
        if not B.get("squeeze"): C.append(("hands come together on the way up (m)", min(a - b for a, b in zip(at("hand_out_", end), at("hand_out_", start))), min(a - b for a, b in zip(at("hand_out_", end), at("hand_out_", start))) > .05))
    if B["fore"]: C += [("forearm off upright at the bottom (deg)", at("fore_off_", end), max(at("fore_off_", end)) < B["fore"][0]), ("forearm off upright, worst on any frame (deg)", most("fore_off_"), most("fore_off_") < B["fore"][1]), ("elbows well bent at the bottom (deg)", at("bend_", end), within(at("bend_", end), 80, 142))]
    else: C += [("elbows softly bent, all frames (deg)", (round(min(mn("bend_" + x) for x in s), 1), round(most("bend_"), 1)), min(mn("bend_" + x) for x in s) > 12 and most("bend_") < 24), ("that bend does not change (deg)", span("bend_"), span("bend_") < 4), ("hand stays on its arc round the shoulder joint, distance changes (m)", span("reach_"), span("reach_") < .010)]
    if "seat" in rows[0]: C += [("hips and thighs to the seat, skin, least / most (m); the shorts stand off at least 0.0065", two("seat"), on("seat", -.008, .006)), ("arms to the seat, nearest (m)", mn("seat_arm"), mn("seat_arm") > .005)]
    if B.get("floor"): C += [("upper arms lie on the floor at the bottom, never in it (m)", (round(rows[end]["pad_arm"], 4), round(mn("pad_arm"), 4)), rows[end]["pad_arm"] < .003 and mn("pad_arm") > -.004), ("hips and upper back on the floor, least / most (m)", (*two("pad_hips"), *two("pad_back")), on("pad_hips", -.010, .008) and on("pad_back", -.010, .004))]
    if B.get("rolls"): C += roll_checks(rows)
    else: C += [("skin of the heel to the floor, least / most (m)", two("heel"), -.004 < mn("heel") and mx("heel") < .002), ("skin of the ball of the foot to the floor, least / most (m)", two("ball"), -.004 < mn("ball") and mx("ball") < .002)]
    return C + [("arm pressed into the trunk, deepest (m)", mn("arm_trunk"), mn("arm_trunk") > -.012), ("forearm pressed into the upper arm, deepest (m)", mn("fore_upper"), mn("fore_upper") > -.030),
                ("no jump: a skin point's step changes from frame to frame at most (m)", jump, jump < .012), ("lowering is slower than the lift (s)", (down, up), down > up * 1.2)]


def bench_view(b, yaw, pitch):
    """how a bench of b degrees (+ = head up) looks from this camera: (degrees it is DRAWN, + = head up; how much the chest side faces the camera, 1 = straight on). Yaw 0 = from the feet, 90 = the side, 180 = from the head"""
    b, y, p = np.radians([b, yaw, pitch])
    return float(np.degrees(np.arctan2(np.cos(b) * np.sin(p) * np.cos(y) + np.sin(b) * np.cos(p), np.cos(b) * abs(np.sin(y))))), float(np.sin(b) * np.cos(y) * np.cos(p) + np.cos(b) * np.sin(p))


def camera_checks(spec):
    """the picture shows the bench as steep as it is (27 Dec 2026: 25 clips showed a flat bench as an incline and a decline as an incline). Limits: every clip the experts sent back was drawn 20 to 53 degrees too
    upright, the passed ones at most 16. The numbers say where things point, not what stands in front of them: look at the picture too. 31 Dec 2026: a pad without a role counts too (incline_cable_fly was drawn 36 degrees too upright and nobody was told). A pad under the chest of a lying man has its own line; an upright back rest is left alone"""
    pads = [p for p in (spec.get("machine") or {}).get("parts", []) if p.get("role") in ("pad", "bench", "back", None) and p.get("name", "back pad" if p.get("role") else "") in (("back pad",) if p.get("role") else ("back pad", "pad", "backrest")) and isinstance(p.get("size"), list) and len(p["size"]) == 3]; b = float((pads[0].get("rot") or [0])[0]) if pads else 0. if BENCHES.get((spec.get("check") or {}).get("move"), {}).get("floor") else 99.
    if not -20 <= b < 62:
        q = [p for p in (spec.get("machine") or {}).get("parts", []) if p.get("role") == "chest" and isinstance(p.get("size"), list) and len(p["size"]) == 3]   # he lies chest-down on it (31 Dec 2026: 33 degrees was drawn as 56 to 60)
        if not q: return []
        e = float((q[0].get("rot") or [0])[0]); d = bench_view(e, spec["camera"]["yaw"], spec["camera"]["pitch"])[0]
        return [("chest pad drawn steeper than it is (deg)", abs(d) - abs(e), abs(d) - abs(e) <= 17)]
    c = spec["camera"]; d, f = bench_view(b, c["yaw"], c["pitch"]); C = [("bench drawn more upright than it is (deg)", d - b, d - b <= 17)]
    if b < 0: C.append(("decline drawn with the head down (deg)", -d, -d >= 10))
    elif b == 0: C.append(("flat bench drawn with the head down at most (deg)", -d, -d <= 31))
    if "chest" in spec.get("primary", []): C.append(("chest side to the camera, 1 = straight on", f, f >= .2))
    return C


def names_used_twice():
    """A move belongs to ONE group of rules. 27 Dec 2026: "sumo" stood for the squat and the deadlift, so the deadlift got the squat's rules and its cloud job died."""
    seen = [k for g in (SQUATS, HINGES, THRUSTS, PUSHES, PULLS, CABLES, PULLEYS, LEGS, BENCHES, DOWNS, ("lateral", "front", "press")) for k in g]
    return sorted({k for k in seen if seen.count(k) > 1})


assert not names_used_twice(), f"one name for two exercises: {names_used_twice()}"
